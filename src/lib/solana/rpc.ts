import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";

export type SolanaCluster = "devnet" | "mainnet-beta";

export function getCluster(): SolanaCluster {
  const raw = process.env.NEXT_PUBLIC_SOLANA_CLUSTER?.trim();
  return raw === "mainnet-beta" ? "mainnet-beta" : "devnet";
}

export function getRpcUrl(cluster: SolanaCluster = getCluster()): string {
  const envUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  if (envUrl) return envUrl;
  return cluster === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com";
}

export function getWsUrl(rpcUrl: string = getRpcUrl()): string {
  if (rpcUrl.startsWith("https://")) return rpcUrl.replace("https://", "wss://");
  if (rpcUrl.startsWith("http://")) return rpcUrl.replace("http://", "ws://");
  return "wss://api.devnet.solana.com";
}

export function createServerRpc(cluster: SolanaCluster = getCluster()) {
  const rpcUrl = getRpcUrl(cluster);
  return createSolanaRpc(rpcUrl);
}

export function createServerRpcSubscriptions(
  cluster: SolanaCluster = getCluster(),
) {
  const rpcUrl = getRpcUrl(cluster);
  return createSolanaRpcSubscriptions(getWsUrl(rpcUrl));
}
