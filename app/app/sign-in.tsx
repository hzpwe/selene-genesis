'use client';
import {
  PrivyProvider,
  usePrivy,
  useLoginWithOAuth,
  useLoginWithEmail,
  useLogin,
} from '@privy-io/react-auth';
import { toSolanaWalletConnectors, useCreateWallet, useExportWallet } from '@privy-io/react-auth/solana';
export type Auth = {
  ready: boolean;
  authenticated: boolean;
  user: any;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  google: () => Promise<void>;
  x: () => Promise<void>;
  wallet: () => void;
  sendEmail: (e: string) => Promise<void>;
  code: (c: string) => Promise<any>;
  createWallet: () => Promise<any>;
  exportWallet: (a: string) => Promise<void>;
} | null;
type Props = { render: (auth: Auth) => React.ReactElement };
function WithPrivy({ render }: Props) {
  const p = usePrivy(),
    { initOAuth } = useLoginWithOAuth(),
    { sendCode, loginWithCode } = useLoginWithEmail(),
    { login } = useLogin();
  const { createWallet } = useCreateWallet(),
    { exportWallet } = useExportWallet();
  const auth = {
    ready: p.ready,
    authenticated: p.authenticated,
    user: p.user,
    logout: p.logout,
    getAccessToken: p.getAccessToken,
    google: () => initOAuth({ provider: 'google' }),
    x: () => initOAuth({ provider: 'twitter' }),
    wallet: () => login({ loginMethods: ['wallet'] }),
    sendEmail: (email: string) => sendCode({ email }),
    code: (c: string) => loginWithCode({ code: c }),
    createWallet: () => (createWallet as any)(),
    exportWallet: (address: string) => exportWallet({ address }),
  };
  return render(auth);
}
export default function SignIn({ appId, render }: Props & { appId: string }) {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['google', 'twitter', 'wallet'],
        appearance: {
          theme: 'dark',
          accentColor: '#b5a2ff',
          walletChainType: 'solana-only',
          landingHeader: 'Enter SELENE',
          loginMessage: 'Your agent is waiting.',
          showWalletLoginFirst: false,
          walletList: ['phantom', 'solflare', 'backpack', 'detected_solana_wallets'],
        },
        embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' } } as any,
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
      }}
    >
      <WithPrivy render={render} />
    </PrivyProvider>
  );
}
