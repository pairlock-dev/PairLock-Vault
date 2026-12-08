//! Minimal ABI encoding for the vault: every argument is a static 32-byte word.

use anyhow::{bail, Context, Result};
use tiny_keccak::{Hasher, Keccak};

pub type B32 = [u8; 32];
pub type Addr = [u8; 20];

pub fn keccak(data: &[u8]) -> B32 {
    let mut k = Keccak::v256();
    let mut out = [0u8; 32];
    k.update(data);
    k.finalize(&mut out);
    out
}

pub fn selector(sig: &str) -> [u8; 4] {
    let h = keccak(sig.as_bytes());
    [h[0], h[1], h[2], h[3]]
}

pub enum Word {
    B32(B32),
    Addr(Addr),
    U(u128),
}

impl Word {
    fn bytes(&self) -> B32 {
        let mut w = [0u8; 32];
        match self {
            Word::B32(b) => w = *b,
            Word::Addr(a) => w[12..].copy_from_slice(a),
            Word::U(n) => w[16..].copy_from_slice(&n.to_be_bytes()),
        }
        w
    }
}

pub fn encode(words: &[Word]) -> Vec<u8> {
    words.iter().flat_map(|w| w.bytes()).collect()
}

pub fn calldata(sig: &str, words: &[Word]) -> Vec<u8> {
    let mut v = selector(sig).to_vec();
    v.extend(encode(words));
    v
}

pub fn hex0x(b: &[u8]) -> String {
    format!("0x{}", hex::encode(b))
}

pub fn parse_hex(s: &str) -> Result<Vec<u8>> {
    hex::decode(s.trim().trim_start_matches("0x")).with_context(|| format!("not hex: {s}"))
}

pub fn parse_b32(s: &str) -> Result<B32> {
    let v = parse_hex(s)?;
    v.try_into()
        .map_err(|_| anyhow::anyhow!("expected 32 bytes: {s}"))
}

pub fn parse_addr(s: &str) -> Result<Addr> {
    let s = s.trim();
    if !s.starts_with("0x") || s.len() != 42 {
        bail!("not a 0x address: {s}");
    }
    let v = parse_hex(s)?;
    let a: Addr = v.try_into().unwrap();
    if a == [0u8; 20] {
        bail!("the zero address cannot be used: ETH sent there is lost");
    }
    Ok(a)
}

/// EIP-55 checksum form.
pub fn checksum(a: &Addr) -> String {
    let lower = hex::encode(a);
    let h = keccak(lower.as_bytes());
    let mut out = String::from("0x");
    for (i, c) in lower.chars().enumerate() {
        let nib = (h[i / 2] >> (if i % 2 == 0 { 4 } else { 0 })) & 0xf;
        out.push(if c.is_ascii_alphabetic() && nib >= 8 {
            c.to_ascii_uppercase()
        } else {
            c
        });
    }
    out
}

/// Parses "1000", "1e18", "1.5e18", "0.25ether", "2 eth", "3gwei" into wei.
pub fn parse_amount(s: &str) -> Result<u128> {
    let t = s.trim().to_lowercase().replace(['_', ' '], "");
    let (num, mul_exp) = if let Some(n) = t.strip_suffix("ether").or_else(|| t.strip_suffix("eth"))
    {
        (n.to_string(), 18u32)
    } else if let Some(n) = t.strip_suffix("gwei") {
        (n.to_string(), 9)
    } else if let Some(n) = t.strip_suffix("wei") {
        (n.to_string(), 0)
    } else {
        (t.clone(), 0)
    };
    let (mant, exp) = match num.split_once('e') {
        Some((m, e)) => (
            m.to_string(),
            e.parse::<u32>()
                .with_context(|| format!("bad exponent in {s}"))?,
        ),
        None => (num.clone(), 0),
    };
    let (int_part, frac_part) = mant.split_once('.').unwrap_or((&mant, ""));
    let total_exp = exp + mul_exp;
    if frac_part.len() as u32 > total_exp {
        bail!("{s} is not a whole number of wei");
    }
    if int_part.is_empty() && frac_part.is_empty() {
        bail!("empty amount");
    }
    let digits = format!(
        "{int_part}{frac_part}{}",
        "0".repeat((total_exp - frac_part.len() as u32) as usize)
    );
    digits
        .trim_start_matches('0')
        .parse::<u128>()
        .or_else(|e| {
            if digits.chars().all(|c| c == '0') {
                Ok(0)
            } else {
                Err(e)
            }
        })
        .with_context(|| format!("bad amount: {s}"))
}

pub fn fmt_eth(wei: u128) -> String {
    let int = wei / 1_000_000_000_000_000_000;
    let frac = wei % 1_000_000_000_000_000_000;
    if frac == 0 {
        return format!("{int} ETH");
    }
    let f = format!("{frac:018}");
    format!("{int}.{} ETH", f.trim_end_matches('0'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keccak_vectors() {
        assert_eq!(
            hex::encode(keccak(b"")),
            "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
        );
        assert_eq!(
            hex::encode(selector("transfer(address,uint256)")),
            "a9059cbb"
        );
    }

    #[test]
    fn amounts() {
        assert_eq!(parse_amount("1e18").unwrap(), 1_000_000_000_000_000_000);
        assert_eq!(parse_amount("1.5e18").unwrap(), 1_500_000_000_000_000_000);
        assert_eq!(parse_amount("0.25ether").unwrap(), 250_000_000_000_000_000);
        assert_eq!(parse_amount("2 eth").unwrap(), 2_000_000_000_000_000_000);
        assert_eq!(parse_amount("3gwei").unwrap(), 3_000_000_000);
        assert_eq!(parse_amount("1000").unwrap(), 1000);
        assert_eq!(parse_amount("0").unwrap(), 0);
        assert!(parse_amount("1.5").is_err());
        assert_eq!(fmt_eth(1_500_000_000_000_000_000), "1.5 ETH");
    }

    #[test]
    fn eip55() {
        let a = parse_addr("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed").unwrap();
        assert_eq!(checksum(&a), "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
    }
}
