//! Records. One record = one secret seed = a chain of `length` commitments for one depositor and
//! one fixed recipient. The seed (optionally password-encrypted) is the only secret; every salt and
//! commitment is derived from it, so one backup covers every withdrawal of the chain.
//!
//!   salt_i = keccak256(abi.encode(SALT_TAG, seed, i))
//!   c_len  = 0
//!   c_i    = keccak256(abi.encode(COMMIT_TAG, chainid, vault, depositor, recipient, start_nonce + i, salt_i, c_{i+1}))
//!
//! The vault stores c_0 at deposit; withdrawal i reveals salt_i and moves the vault to c_{i+1}.

use crate::abi::{self, keccak, Addr, Word, B32};
use anyhow::{anyhow, bail, Context, Result};
use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::{aead::Aead, aead::Payload, KeyInit, XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const COMMIT_TAG_STR: &str = "pairlock-vault.commit.v2";
pub const SALT_TAG_STR: &str = "pairlock-vault.salt.v2";
pub const VERSION: u32 = 2;
pub const MAX_LENGTH: u32 = 1024;

#[derive(Serialize, Deserialize, Clone)]
pub struct Encrypted {
    pub kdf: String,
    pub m_cost: u32,
    pub t_cost: u32,
    pub p_cost: u32,
    pub kdf_salt: String,
    pub cipher: String,
    pub nonce: String,
    pub ciphertext: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Record {
    pub version: u32,
    pub chain_id: u64,
    pub vault: String,
    pub depositor: String,
    pub recipient: String,
    /// vault nonce of the first link
    pub start_nonce: u64,
    /// number of withdrawals the chain allows; the last one closes the account
    pub length: u32,
    /// first commitment (the one depositAndCommit stores)
    pub commitment: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub seed: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub encrypted_seed: Option<Encrypted>,
    pub created_at: u64,
}

pub fn random32() -> Result<B32> {
    let mut b = [0u8; 32];
    getrandom::getrandom(&mut b).map_err(|e| anyhow!("OS random generator failed: {e}"))?;
    Ok(b)
}

pub fn salt_at(seed: &B32, i: u32) -> B32 {
    keccak(&abi::encode(&[
        Word::B32(keccak(SALT_TAG_STR.as_bytes())),
        Word::B32(*seed),
        Word::U(i as u128),
    ]))
}

/// Same as Vault.commitmentOf.
pub fn commitment(
    chain_id: u64,
    vault: &Addr,
    depositor: &Addr,
    recipient: &Addr,
    nonce: u64,
    salt: &B32,
    next: &B32,
) -> B32 {
    keccak(&abi::encode(&[
        Word::B32(keccak(COMMIT_TAG_STR.as_bytes())),
        Word::U(chain_id as u128),
        Word::Addr(*vault),
        Word::Addr(*depositor),
        Word::Addr(*recipient),
        Word::U(nonce as u128),
        Word::B32(*salt),
        Word::B32(*next),
    ]))
}

/// Every link of the chain: (salts, commits) with commits.len() == length + 1 and commits[length] == 0.
pub struct Links {
    pub salts: Vec<B32>,
    pub commits: Vec<B32>,
}

pub fn derive(
    chain_id: u64,
    vault: &Addr,
    dep: &Addr,
    rcp: &Addr,
    start: u64,
    length: u32,
    seed: &B32,
) -> Links {
    let n = length as usize;
    let salts: Vec<B32> = (0..length).map(|i| salt_at(seed, i)).collect();
    let mut commits = vec![[0u8; 32]; n + 1];
    for i in (0..n).rev() {
        commits[i] = commitment(
            chain_id,
            vault,
            dep,
            rcp,
            start + i as u64,
            &salts[i],
            &commits[i + 1],
        );
    }
    Links { salts, commits }
}

fn kdf(password: &str, salt: &[u8], m: u32, t: u32, p: u32) -> Result<[u8; 32]> {
    let params = Params::new(m, t, p, Some(32)).map_err(|e| anyhow!("argon2 params: {e}"))?;
    let mut key = [0u8; 32];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| anyhow!("argon2: {e}"))?;
    Ok(key)
}

/// argon2id (64 MiB, 3 passes) -> XChaCha20-Poly1305. The first commitment is the associated data,
/// so a ciphertext cannot be moved to another record.
pub fn encrypt(secret: &B32, password: &str, commitment: &B32) -> Result<Encrypted> {
    let (m, t, p) = (65536, 3, 1);
    let ks: [u8; 16] = random32()?[..16].try_into().unwrap();
    let nonce: [u8; 24] = random32()?[..24].try_into().unwrap();
    let key = kdf(password, &ks, m, t, p)?;
    let ct = XChaCha20Poly1305::new(&key.into())
        .encrypt(
            XNonce::from_slice(&nonce),
            Payload {
                msg: secret,
                aad: commitment,
            },
        )
        .map_err(|_| anyhow!("encryption failed"))?;
    Ok(Encrypted {
        kdf: "argon2id".into(),
        m_cost: m,
        t_cost: t,
        p_cost: p,
        kdf_salt: abi::hex0x(&ks),
        cipher: "xchacha20poly1305".into(),
        nonce: abi::hex0x(&nonce),
        ciphertext: abi::hex0x(&ct),
    })
}

pub fn decrypt(e: &Encrypted, password: &str, commitment: &B32) -> Result<B32> {
    if e.kdf != "argon2id" || e.cipher != "xchacha20poly1305" {
        bail!("unsupported encryption {}/{}", e.kdf, e.cipher);
    }
    // refuse parameters that would hang or exhaust memory on a tampered file
    if e.m_cost > 1 << 21 || e.t_cost > 16 || e.p_cost > 8 {
        bail!("argon2 parameters out of range");
    }
    let key = kdf(
        password,
        &abi::parse_hex(&e.kdf_salt)?,
        e.m_cost,
        e.t_cost,
        e.p_cost,
    )?;
    let nonce = abi::parse_hex(&e.nonce)?;
    if nonce.len() != 24 {
        bail!("bad nonce length");
    }
    let pt = XChaCha20Poly1305::new(&key.into())
        .decrypt(
            XNonce::from_slice(&nonce),
            Payload {
                msg: &abi::parse_hex(&e.ciphertext)?,
                aad: commitment,
            },
        )
        .map_err(|_| anyhow!("wrong password, or the record was modified"))?;
    pt.try_into()
        .map_err(|_| anyhow!("decrypted secret has the wrong length"))
}

impl Record {
    pub fn load(path: &Path) -> Result<Record> {
        let s = std::fs::read_to_string(path)
            .with_context(|| format!("cannot read {}", path.display()))?;
        let v: serde_json::Value =
            serde_json::from_str(&s).with_context(|| format!("{} is not JSON", path.display()))?;
        match v.get("version").and_then(|x| x.as_u64()) {
            Some(2) => {}
            Some(1) => bail!("{} is a version 1 record from the old vault design; it does not work with this vault", path.display()),
            other => bail!("unsupported record version {other:?}"),
        }
        let r: Record = serde_json::from_value(v)
            .with_context(|| format!("{} is not a record", path.display()))?;
        if r.length == 0 || r.length > MAX_LENGTH {
            bail!("record length {} is out of range", r.length);
        }
        Ok(r)
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        if path.exists() {
            bail!(
                "{} already exists; refusing to overwrite a record",
                path.display()
            );
        }
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, serde_json::to_string_pretty(self)? + "\n")
            .with_context(|| format!("cannot write {}", tmp.display()))?;
        std::fs::rename(&tmp, path).with_context(|| format!("cannot write {}", path.display()))
    }

    pub fn vault(&self) -> Result<Addr> {
        abi::parse_addr(&self.vault)
    }
    pub fn depositor(&self) -> Result<Addr> {
        abi::parse_addr(&self.depositor)
    }
    pub fn recipient(&self) -> Result<Addr> {
        abi::parse_addr(&self.recipient)
    }
    pub fn commitment(&self) -> Result<B32> {
        abi::parse_b32(&self.commitment)
    }
    pub fn is_encrypted(&self) -> bool {
        self.encrypted_seed.is_some()
    }

    /// Opens the seed, derives the chain and checks it really produces the record's first commitment.
    pub fn open(&self, password: Option<&str>) -> Result<Links> {
        let c0 = self.commitment()?;
        let seed = match (&self.seed, &self.encrypted_seed) {
            (Some(s), _) => abi::parse_b32(s)?,
            (None, Some(e)) => decrypt(
                e,
                password
                    .ok_or_else(|| anyhow!("this record is encrypted; a password is needed"))?,
                &c0,
            )?,
            (None, None) => bail!("record has no seed"),
        };
        let links = derive(
            self.chain_id,
            &self.vault()?,
            &self.depositor()?,
            &self.recipient()?,
            self.start_nonce,
            self.length,
            &seed,
        );
        if links.commits[0] != c0 {
            bail!("the seed does not produce this record's commitment (record is corrupt)");
        }
        Ok(links)
    }

    /// Index of the link for a vault nonce, if the nonce belongs to this chain.
    pub fn index_of(&self, nonce: u64) -> Option<u32> {
        let i = nonce.checked_sub(self.start_nonce)?;
        (i < self.length as u64).then_some(i as u32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encrypt_roundtrip_and_aad() {
        let s = random32().unwrap();
        let c = [7u8; 32];
        let e = encrypt(&s, "pw-12345", &c).unwrap();
        assert_eq!(decrypt(&e, "pw-12345", &c).unwrap(), s);
        assert!(decrypt(&e, "wrong", &c).is_err());
        assert!(decrypt(&e, "pw-12345", &[8u8; 32]).is_err());
    }

    /// The chain ends in 0 and links point at each other (scripts/interop.mjs checks it against the contract).
    #[test]
    fn chain_shape() {
        let v = [0x11u8; 20];
        let d = [0x22u8; 20];
        let seed = [0x33u8; 32];
        let l = derive(31337, &v, &d, &d, 5, 3, &seed);
        assert_eq!(l.commits.len(), 4);
        assert_eq!(l.commits[3], [0u8; 32]);
        assert_eq!(
            l.commits[2],
            commitment(31337, &v, &d, &d, 7, &l.salts[2], &[0u8; 32])
        );
        assert_eq!(
            l.commits[0],
            commitment(31337, &v, &d, &d, 5, &l.salts[0], &l.commits[1])
        );
        assert_ne!(l.salts[0], l.salts[1]);
    }
}
