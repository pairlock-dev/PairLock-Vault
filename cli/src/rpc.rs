//! Read-only JSON-RPC: eth_chainId, eth_blockNumber, eth_getCode, eth_call. Nothing here can sign or send.

use crate::abi::{self, Addr, Word, B32};
use anyhow::{anyhow, bail, Result};
use serde_json::{json, Value};

pub struct Rpc {
    url: String,
}

#[derive(Debug)]
pub struct Status {
    pub active: bool,
    pub balance: u128,
    pub nonce: u64,
    pub commitment: B32,
    pub claimable: u128,
}

impl Rpc {
    pub fn new(url: &str) -> Self {
        Rpc {
            url: url.to_string(),
        }
    }

    fn call(&self, method: &str, params: Value) -> Result<Value> {
        let res: Value = ureq::post(&self.url)
            .timeout(std::time::Duration::from_secs(20))
            .send_json(json!({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}))
            .map_err(|e| anyhow!("RPC {method} failed: {e}"))?
            .into_json()?;
        if let Some(err) = res.get("error") {
            bail!("RPC {method} error: {err}");
        }
        res.get("result")
            .cloned()
            .ok_or_else(|| anyhow!("RPC {method}: no result"))
    }

    fn hex_u64(v: &Value) -> Result<u64> {
        let s = v.as_str().ok_or_else(|| anyhow!("expected hex string"))?;
        Ok(u64::from_str_radix(s.trim_start_matches("0x"), 16)?)
    }

    pub fn chain_id(&self) -> Result<u64> {
        Self::hex_u64(&self.call("eth_chainId", json!([]))?)
    }

    pub fn block_number(&self) -> Result<u64> {
        Self::hex_u64(&self.call("eth_blockNumber", json!([]))?)
    }

    pub fn has_code(&self, a: &Addr) -> Result<bool> {
        let c = self.call("eth_getCode", json!([abi::hex0x(a), "latest"]))?;
        Ok(c.as_str().map(|s| s.len() > 2).unwrap_or(false))
    }

    pub fn eth_call(&self, to: &Addr, data: &[u8]) -> Result<Vec<u8>> {
        let r = self.call(
            "eth_call",
            json!([{"to": abi::hex0x(to), "data": abi::hex0x(data)}, "latest"]),
        )?;
        abi::parse_hex(r.as_str().unwrap_or("0x"))
    }

    pub fn status(&self, vault: &Addr, depositor: &Addr) -> Result<Status> {
        let out = self.eth_call(
            vault,
            &abi::calldata("status(address)", &[Word::Addr(*depositor)]),
        )?;
        if out.len() != 5 * 32 {
            bail!(
                "unexpected status() answer: is {} a PairLock vault (v2)?",
                abi::hex0x(vault)
            );
        }
        let w = |i: usize| -> &[u8] { &out[i * 32..(i + 1) * 32] };
        let u = |i: usize| -> u128 { u128::from_be_bytes(w(i)[16..].try_into().unwrap()) };
        Ok(Status {
            active: u(0) != 0,
            balance: u(1),
            nonce: u(2) as u64,
            commitment: w(3).try_into().unwrap(),
            claimable: u(4),
        })
    }
}
