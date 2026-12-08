//! Offline CLI for PairLock Vault.
//! It makes records and prints calldata. It never signs and never sends transactions.

mod abi;
mod record;
mod rpc;

use abi::{fmt_eth, hex0x, parse_addr, parse_amount, Word};
use anyhow::{bail, Context, Result};
use clap::{Parser, Subcommand};
use record::Record;
use std::path::{Path, PathBuf};

const WITHDRAW_SIG: &str = "withdraw(bytes32,address,uint256,bytes32,bool)";
/// Gas limit to sign withdrawals with: covers the vault's InsufficientGas floor with margin.
const WITHDRAW_GAS: u64 = 300_000;

#[derive(Parser)]
#[command(
    name = "pairlock",
    version,
    about = "PairLock Vault CLI. Prints calldata; never signs, never sends."
)]
struct Cli {
    /// Folder for records
    #[arg(long, global = true, env = "PAIRLOCK_DIR", default_value = ".pairlock")]
    dir: PathBuf,
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Create the local records folder
    Init,
    /// Draw a new secret seed, save a record and print the deposit calldata
    Commit {
        #[arg(long, env = "VAULT")]
        vault: String,
        /// Your wallet (msg.sender of every vault call)
        #[arg(long)]
        depositor: String,
        /// Where every withdrawal of this record pays. Defaults to the depositor. Fixed for the whole record.
        #[arg(long)]
        recipient: Option<String>,
        /// Number of withdrawals the record allows (the last one closes the account)
        #[arg(long, default_value_t = 64)]
        length: u32,
        /// Read chain id and nonce from this RPC (read-only)
        #[arg(long, env = "RPC_URL")]
        rpc: Option<String>,
        /// Needed without --rpc
        #[arg(long)]
        chain_id: Option<u64>,
        /// Needed without --rpc when reopening a closed account
        #[arg(long)]
        nonce: Option<u64>,
        /// Store the seed in plain text (not recommended)
        #[arg(long)]
        no_encrypt: bool,
        #[arg(long)]
        out: Option<PathBuf>,
    },
    /// Print the calldata of the next withdrawal (one transaction)
    EncodeWithdraw {
        #[arg(long)]
        record: PathBuf,
        /// Amount to withdraw: 1e18, 0.5ether, 1000 (wei)
        #[arg(long, conflicts_with = "close", required_unless_present = "close")]
        amount: Option<String>,
        /// Close the account: pay the whole balance
        #[arg(long)]
        close: bool,
        /// Check the record against the chain and find the current link (read-only)
        #[arg(long, env = "RPC_URL", required_unless_present = "nonce")]
        rpc: Option<String>,
        /// Current vault nonce, for offline use without --rpc
        #[arg(long)]
        nonce: Option<u64>,
        /// Do not refuse when --rpc shows a problem
        #[arg(long)]
        force: bool,
    },
    /// Print the calldata to add ETH to the record's active account
    TopUp {
        #[arg(long)]
        record: PathBuf,
        #[arg(long, env = "RPC_URL", required_unless_present = "nonce")]
        rpc: Option<String>,
        #[arg(long)]
        nonce: Option<u64>,
    },
    /// Read-only check of an account (and of a record against it)
    Status {
        #[arg(long)]
        record: Option<PathBuf>,
        #[arg(long, env = "VAULT")]
        vault: Option<String>,
        #[arg(long)]
        depositor: Option<String>,
        #[arg(long, env = "RPC_URL")]
        rpc: String,
    },
}

fn password(confirm: bool) -> Result<String> {
    if let Ok(p) = std::env::var("PAIRLOCK_PASSWORD") {
        if confirm && p.len() < 8 {
            bail!("use at least 8 characters");
        }
        return Ok(p);
    }
    let p = rpassword::prompt_password("Record password: ")?;
    if confirm {
        if p.len() < 8 {
            bail!("use at least 8 characters");
        }
        if rpassword::prompt_password("Repeat password: ")? != p {
            bail!("passwords do not match");
        }
    }
    Ok(p)
}

fn record_path(dir: &Path, depositor: &abi::Addr, nonce: u64) -> PathBuf {
    dir.join("records")
        .join(format!("{}-n{}.json", &hex::encode(depositor)[..8], nonce))
}

fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn init(dir: &Path) -> Result<()> {
    let rec = dir.join("records");
    std::fs::create_dir_all(&rec).with_context(|| format!("cannot create {}", rec.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
        std::fs::set_permissions(&rec, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

fn check_vault(rpc: &rpc::Rpc, vault: &abi::Addr, want_chain: Option<u64>) -> Result<u64> {
    let id = rpc.chain_id()?;
    if let Some(w) = want_chain {
        if w != id {
            bail!("record is for chain {w}, RPC is chain {id}");
        }
    }
    if !rpc.has_code(vault)? {
        bail!("no contract at {} on chain {id}", hex0x(vault));
    }
    Ok(id)
}

/// Finds the current link: (index, on-chain status if read). Refuses records that do not match the vault.
fn current_link(
    rec: &Record,
    links: &record::Links,
    rpc: Option<&str>,
    nonce: Option<u64>,
    force: bool,
) -> Result<(u32, Option<rpc::Status>)> {
    let (nonce, st) = match rpc {
        Some(url) => {
            let r = rpc::Rpc::new(url);
            check_vault(&r, &rec.vault()?, Some(rec.chain_id))?;
            let st = r.status(&rec.vault()?, &rec.depositor()?)?;
            if let Some(n) = nonce {
                if n != st.nonce {
                    bail!("--nonce {n} but the vault is at nonce {}", st.nonce);
                }
            }
            (st.nonce, Some(st))
        }
        None => (
            nonce.context("give --rpc, or --nonce for offline use")?,
            None,
        ),
    };
    let i = match rec.index_of(nonce) {
        Some(i) => i,
        None if nonce < rec.start_nonce => bail!(
            "the vault is at nonce {nonce}, before this record starts ({})",
            rec.start_nonce
        ),
        None => bail!(
            "this record is used up: the vault is at nonce {nonce}, the record covered {}..{}",
            rec.start_nonce,
            rec.start_nonce + rec.length as u64 - 1
        ),
    };
    if let Some(st) = &st {
        let mut problems = vec![];
        if !st.active {
            problems.push("the account is not active (closed, or never opened)".to_string());
        } else if st.commitment != links.commits[i as usize] {
            problems.push("the vault's commitment is not this record's: the account was reopened with another record".into());
        }
        if !problems.is_empty() {
            for p in &problems {
                eprintln!("warning: {p}");
            }
            if !force {
                bail!("refusing (use --force to encode anyway)");
            }
        }
    }
    Ok((i, st))
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e:#}");
        std::process::exit(1);
    }
}

fn run() -> Result<()> {
    let cli = Cli::parse();
    match cli.cmd {
        Cmd::Init => {
            init(&cli.dir)?;
            println!("created {}", cli.dir.join("records").display());
            println!(
                "back this folder up offline: without a record its deposit cannot be withdrawn"
            );
        }

        Cmd::Commit {
            vault,
            depositor,
            recipient,
            length,
            rpc,
            chain_id,
            nonce,
            no_encrypt,
            out,
        } => {
            let vault = parse_addr(&vault)?;
            let dep = parse_addr(&depositor)?;
            let rcp = match recipient {
                Some(r) => parse_addr(&r)?,
                None => dep,
            };
            if length == 0 || length > record::MAX_LENGTH {
                bail!("--length must be 1..={}", record::MAX_LENGTH);
            }
            let (chain_id, nonce) = match rpc {
                Some(url) => {
                    let r = rpc::Rpc::new(&url);
                    let id = check_vault(&r, &vault, chain_id)?;
                    let st = r.status(&vault, &dep)?;
                    if st.active {
                        bail!("{} already has an active account (nonce {}). Withdraw or top up with its record.", abi::checksum(&dep), st.nonce);
                    }
                    if let Some(n) = nonce {
                        if n != st.nonce {
                            bail!("--nonce {n} but the vault is at nonce {}", st.nonce);
                        }
                    }
                    (id, st.nonce)
                }
                None => (
                    chain_id.context("--chain-id is needed without --rpc")?,
                    nonce.unwrap_or(0),
                ),
            };
            let seed = record::random32()?;
            let links = record::derive(chain_id, &vault, &dep, &rcp, nonce, length, &seed);
            let c0 = links.commits[0];
            let (seed_field, enc) = if no_encrypt {
                (Some(hex0x(&seed)), None)
            } else {
                (None, Some(record::encrypt(&seed, &password(true)?, &c0)?))
            };
            let rec = Record {
                version: record::VERSION,
                chain_id,
                vault: abi::checksum(&vault),
                depositor: abi::checksum(&dep),
                recipient: abi::checksum(&rcp),
                start_nonce: nonce,
                length,
                commitment: hex0x(&c0),
                seed: seed_field,
                encrypted_seed: enc,
                created_at: now(),
            };
            init(&cli.dir)?;
            let path = out.unwrap_or_else(|| record_path(&cli.dir, &dep, nonce));
            rec.save(&path)?;
            println!("record:      {}", path.display());
            println!("commitment:  {}", hex0x(&c0));
            println!(
                "recipient:   {} (fixed for every withdrawal of this record)",
                abi::checksum(&rcp)
            );
            println!(
                "withdrawals: {length} (nonce {nonce} to {})",
                nonce + length as u64 - 1
            );
            println!();
            println!("Back the record up before you deposit. Without it the deposit cannot be withdrawn.");
            println!();
            println!(
                "deposit (send from {} with the ETH you want to lock as value):",
                abi::checksum(&dep)
            );
            println!("  to:   {}", abi::checksum(&vault));
            println!(
                "  data: {}",
                hex0x(&abi::calldata(
                    "depositAndCommit(bytes32)",
                    &[Word::B32(c0)]
                ))
            );
            println!(
                "  cast send {} \"depositAndCommit(bytes32)\" {} --value <amount>",
                abi::checksum(&vault),
                hex0x(&c0)
            );
        }

        Cmd::EncodeWithdraw {
            record: path,
            amount,
            close,
            rpc,
            nonce,
            force,
        } => {
            let rec = Record::load(&path)?;
            let pw = if rec.is_encrypted() {
                Some(password(false)?)
            } else {
                None
            };
            let links = rec.open(pw.as_deref())?;
            let (i, st) = current_link(&rec, &links, rpc.as_deref(), nonce, force)?;
            let last = i + 1 == rec.length;
            let close = close || last;
            let amount = if close {
                0
            } else {
                parse_amount(amount.as_deref().unwrap())?
            };
            if let Some(st) = &st {
                if !close && amount > st.balance && !force {
                    bail!(
                        "amount {} is more than the balance {}",
                        fmt_eth(amount),
                        fmt_eth(st.balance)
                    );
                }
            }
            let rcp = rec.recipient()?;
            let next = links.commits[i as usize + 1];
            let data = abi::calldata(
                WITHDRAW_SIG,
                &[
                    Word::B32(links.salts[i as usize]),
                    Word::Addr(rcp),
                    Word::U(amount),
                    Word::B32(next),
                    Word::U(close as u128),
                ],
            );
            println!(
                "link:      {} of {} (vault nonce {})",
                i + 1,
                rec.length,
                rec.start_nonce + i as u64
            );
            if close {
                let bal = st
                    .as_ref()
                    .map(|s| fmt_eth(s.balance))
                    .unwrap_or_else(|| "the whole balance".into());
                println!(
                    "action:    CLOSE: pays {bal} to {}{}",
                    rec.recipient,
                    if last {
                        " (last link of this record)"
                    } else {
                        ""
                    }
                );
            } else {
                println!(
                    "action:    withdraw {} to {}",
                    fmt_eth(amount),
                    rec.recipient
                );
                println!(
                    "left:      {} more withdrawals with this record",
                    rec.length - i - 1
                );
            }
            println!();
            println!(
                "send from {} (gas limit {WITHDRAW_GAS} or more):",
                rec.depositor
            );
            println!("  to:   {}", rec.vault);
            println!("  data: {}", hex0x(&data));
            println!();
            println!("The data contains this link's secret. Even if it leaks or the transaction fails, the secret");
            println!(
                "can only pay {} and only move the account to your own next link.",
                rec.recipient
            );
        }

        Cmd::TopUp {
            record: path,
            rpc,
            nonce,
        } => {
            let rec = Record::load(&path)?;
            let pw = if rec.is_encrypted() {
                Some(password(false)?)
            } else {
                None
            };
            let links = rec.open(pw.as_deref())?;
            let (i, _) = current_link(&rec, &links, rpc.as_deref(), nonce, false)?;
            let c = links.commits[i as usize];
            println!(
                "top up (send from {} with the ETH to add as value):",
                rec.depositor
            );
            println!("  to:   {}", rec.vault);
            println!(
                "  data: {}",
                hex0x(&abi::calldata("deposit(bytes32)", &[Word::B32(c)]))
            );
            println!(
                "  cast send {} \"deposit(bytes32)\" {} --value <amount>",
                rec.vault,
                hex0x(&c)
            );
        }

        Cmd::Status {
            record: path,
            vault,
            depositor,
            rpc,
        } => {
            let rec = match &path {
                Some(p) => Some(Record::load(p)?),
                None => None,
            };
            let vault = match (&rec, vault) {
                (Some(r), _) => r.vault()?,
                (None, Some(v)) => parse_addr(&v)?,
                _ => bail!("give --record, or --vault and --depositor"),
            };
            let dep = match (&rec, depositor) {
                (Some(r), _) => r.depositor()?,
                (None, Some(d)) => parse_addr(&d)?,
                _ => bail!("give --record, or --vault and --depositor"),
            };
            let r = rpc::Rpc::new(&rpc);
            let id = check_vault(&r, &vault, rec.as_ref().map(|x| x.chain_id))?;
            let block = r.block_number()?;
            let st = r.status(&vault, &dep)?;
            println!("chain:      {id} (block {block})");
            println!("vault:      {}", abi::checksum(&vault));
            println!("depositor:  {}", abi::checksum(&dep));
            println!("active:     {}", if st.active { "yes" } else { "no" });
            println!("balance:    {}", fmt_eth(st.balance));
            println!("nonce:      {}", st.nonce);
            println!(
                "commitment: {}",
                if st.active {
                    hex0x(&st.commitment)
                } else {
                    "none".into()
                }
            );
            if st.claimable > 0 {
                println!(
                    "claimable:  {} (a payout to this address failed; call claim() from it)",
                    fmt_eth(st.claimable)
                );
            }
            let mut ready = st.active && st.balance > 0;
            if let Some(rec) = &rec {
                // matching needs the secret; without a password only the position is checked
                match rec.index_of(st.nonce) {
                    None if st.nonce >= rec.start_nonce + rec.length as u64 => {
                        ready = false;
                        println!(
                            "record:     used up (it covered nonce {}..{})",
                            rec.start_nonce,
                            rec.start_nonce + rec.length as u64 - 1
                        );
                    }
                    None => {
                        ready = false;
                        println!(
                            "record:     starts at nonce {}, after the vault's",
                            rec.start_nonce
                        );
                    }
                    Some(i) if i == 0 && rec.commitment.to_lowercase() != hex0x(&st.commitment) => {
                        ready = false;
                        println!("record:     does not match the vault's commitment");
                    }
                    Some(i) => {
                        println!(
                            "record:     link {} of {} ({} withdrawals left)",
                            i + 1,
                            rec.length,
                            rec.length - i
                        );
                    }
                }
            }
            println!("ready_to_withdraw: {}", if ready { "yes" } else { "no" });
        }
    }
    Ok(())
}
