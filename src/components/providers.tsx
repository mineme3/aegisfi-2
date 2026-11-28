"use client";

import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { walletSigner } from "@solana/kit-plugin-wallet";
import { ClientProvider, useClient } from "@solana/react";
import { useMemo, type ReactNode } from "react";
import { getCluster, getRpcUrl, getWsUrl } from "@/lib/solana/rpc";

export function createAegisSolanaClient() {
  const cluster = getCluster();
  const rpcUrl = getRpcUrl(cluster);
  const rpcSubscriptionsUrl = getWsUrl(rpcUrl);
  const chain = cluster === "mainnet-beta" ? "solana:mainnet" : "solana:devnet";

  return createClient()
    .use(walletSigner({ chain }))
    .use(
      solanaRpc({
        rpcUrl,
        rpcSubscriptionsUrl,
        transactionConfig: {
          version: 1,
        },
      }),
    );
}

export type AegisSolanaClient = ReturnType<typeof createAegisSolanaClient>;

export function useAegisClient(): AegisSolanaClient {
  return useClient<AegisSolanaClient>();
}

export function Providers({ children }: { children: ReactNode }) {
  const client = useMemo(() => createAegisSolanaClient(), []);

  return <ClientProvider client={client}>{children}</ClientProvider>;
}
