"use client";

import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from "@solana/kit-plugin-wallet/react";
import { LogOutIcon, ShieldCheckIcon, WalletIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useAegisClient } from "@/components/providers";
import { AddressDisplay } from "@/components/sol/address-display";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getCluster } from "@/lib/solana/rpc";

const emptySubscribe = () => () => {};

export function WalletButton() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const client = useAegisClient();
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const connect = useConnect(client);
  const disconnect = useDisconnect(client);
  const [open, setOpen] = useState(false);

  const cluster = getCluster();
  const explorerBase = "https://explorer.solana.com/address";
  const supportsV1 = connected?.supportedTransactionVersions.has(1) ?? false;

  const fallbackButton = (
    <Button
      variant="outline"
      size="sm"
      disabled
      className="h-9 rounded-xl border-[#252E38] bg-[#11171D] text-[#94A3B8] gap-2"
    >
      <WalletIcon className="size-4" />
      <span className="hidden sm:inline">Wallet</span>
    </Button>
  );

  if (!mounted) {
    return fallbackButton;
  }

  return (
    <WalletReadyGate client={client} fallback={fallbackButton}>
      {connected ? (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#252E38] bg-[#11171D] px-3 py-1.5">
            <span
              className="size-2 rounded-full bg-[#00C995] shrink-0"
              aria-hidden="true"
            />
            <AddressDisplay
              address={connected.account.address}
              truncateChars={[4, 4]}
              explorerUrl={explorerBase}
              className="text-xs text-[#F1F5F9]"
            />
            <span
              className="hidden sm:inline-flex items-center rounded-md border border-[#252E38] bg-[#0B0F12] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-[#94A3B8]"
              title="Supported Solana transaction version"
            >
              {supportsV1 ? "v1" : "v0"}
            </span>
          </div>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => disconnect.dispatch()}
            disabled={disconnect.isRunning}
            title="Disconnect wallet"
            aria-label="Disconnect wallet"
            className="h-9 w-9 rounded-xl border-[#252E38] bg-[#11171D] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#344150]"
          >
            <LogOutIcon className="size-4" />
          </Button>
        </div>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              size="sm"
              className="h-9 rounded-xl bg-[#00C995] text-[#052018] hover:bg-[#00b585] font-semibold gap-2 px-3.5"
            >
              <WalletIcon className="size-4" />
              <span>Connect Wallet</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md rounded-2xl border-[#252E38] bg-[#11171D]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#F1F5F9]">
                <ShieldCheckIcon className="size-5 text-[#00C995]" />
                Connect Solana Wallet
              </DialogTitle>
              <DialogDescription className="text-[#94A3B8]">
                Connect a Wallet Standard provider on{" "}
                <span className="font-mono text-[#F1F5F9]">{cluster}</span> to
                publish listings, cast community reactions, and manage your
                GuardVault.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2 py-2">
              {wallets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#252E38] bg-[#0B0F12] p-4 text-sm text-[#94A3B8] leading-relaxed">
                  No Solana wallet extension detected in this browser. Install
                  Phantom, Solflare, or Backpack (set to{" "}
                  <span className="font-mono text-[#F1F5F9]">{cluster}</span>)
                  to sign on-chain transactions, or browse the feed and run
                  audits read-only.
                </div>
              ) : (
                wallets.map((wallet) => (
                  <Button
                    key={wallet.name}
                    variant="outline"
                    className="h-12 justify-between rounded-xl border-[#252E38] bg-[#0B0F12] px-4 hover:bg-[#172028] hover:border-[#344150]"
                    disabled={connect.isRunning}
                    onClick={async () => {
                      await connect.dispatchAsync(wallet);
                      setOpen(false);
                    }}
                  >
                    <span className="flex items-center gap-3 font-medium text-[#F1F5F9]">
                      {wallet.icon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={wallet.icon}
                          alt={wallet.name}
                          className="size-6 rounded-md"
                        />
                      ) : (
                        <WalletIcon className="size-5 text-[#00C995]" />
                      )}
                      {wallet.name}
                    </span>
                    <span className="text-xs text-[#94A3B8]">
                      {connect.isRunning ? "Connecting…" : "Connect"}
                    </span>
                  </Button>
                ))
              )}
              {connect.error ? (
                <p className="text-xs text-[#F05252] mt-1">
                  {connect.error instanceof Error
                    ? connect.error.message
                    : "Failed to connect wallet"}
                </p>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </WalletReadyGate>
  );
}
