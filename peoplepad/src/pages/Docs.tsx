import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSession } from '@/lib/session';
import { GENESIS_SLOTS, MAX_LAUNCHER_BPS, MODEL_ATTEMPTS, pct } from '@shared/types';
import { SectionHead } from '@/components/ui';

const TOC = [
  ['what', 'What it is'], ['flow', 'The flow'], ['coin', 'Your coin'], ['fees', 'Fees'], ['rules', 'Rules'], ['data', 'Your data'], ['soon', 'Not live yet'], ['risk', 'Risks'],
] as const;

function Block({ id, n, title, children }: { id: string; n: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="glass scroll-mt-28 rounded-[30px] p-6 sm:p-9">
      <p className="lab"><span className="text-ink/45">{n}</span>{title}</p>
      <div className="mt-5 grid max-w-3xl gap-4 text-[16.5px] font-medium leading-[1.65] text-ink/70 [&_b]:font-extrabold [&_b]:text-ink [&_h3]:display [&_h3]:mt-3 [&_h3]:text-[22px] [&_h3]:text-ink [&_li]:pl-1 [&_ol]:grid [&_ol]:list-decimal [&_ol]:gap-2.5 [&_ol]:pl-6 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2.5 [&_ul]:pl-6">{children}</div>
    </section>
  );
}

export default function Docs() {
  const { status } = useSession(); const platform = status?.platform.wallet ? status.platform.bps : 0;
  return (
    <div className="page pb-10 pt-10 sm:pt-14">
      <SectionHead code="PP" label="How it works" title="The plain version.">What PeoplePad does, what your wallet signs, where the fees go and what is not built yet.</SectionHead>
      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="On this page" className="no-scrollbar -mx-4 overflow-x-auto px-4 lg:sticky lg:top-28 lg:mx-0 lg:px-0">
          <ul className="flex gap-1.5 lg:flex-col">
            {TOC.map(([id, label]) => <li key={id}><a href={`#${id}`} className="press block whitespace-nowrap rounded-full px-4 py-2.5 text-[14px] font-bold text-ink/60 shadow-[inset_0_0_0_1.5px_rgba(12,13,16,.1)] hover:bg-white hover:text-ink lg:shadow-none">{label}</a></li>)}
          </ul>
        </nav>
        <div className="grid gap-4">
          <Block id="what" n="01" title="What it is">
            <p><b>PeoplePad turns you into four things:</b> a studio portrait, a cartoon, a 3D double you can spin, and a coin on Solana with your name on it.</p>
            <p>The coin is created on pump.fun by <b>your own wallet</b>. PeoplePad prepares the request and shows your page. It never holds your keys, your coin or your fees.</p>
          </Block>
          <Block id="flow" n="02" title="The flow">
            <ol>
              <li><b>Sign in</b> with a Solana wallet. It is a free signature.</li>
              <li><b>Agree</b> to three statements: you are an adult, this is you, and PeoplePad may make and show your likeness.</li>
              <li><b>Scan.</b> One face photo, and a full-body photo if you want a closer 3D double. The camera tracks you on your device and takes the shot by itself. You can upload instead.</li>
              <li><b>Create.</b> Your portrait, full-body image and cartoon are generated. The 3D double is built from one of them. You get {MODEL_ATTEMPTS} builds.</li>
              <li><b>Set up your coin.</b> Name, ticker, picture and where creator fees go.</li>
              <li><b>Launch.</b> pump.fun builds the transaction, your wallet shows it, you approve it. Your page goes live when Solana confirms it.</li>
            </ol>
            <p>The first {GENESIS_SLOTS} people to launch get a Genesis number on their page.</p>
          </Block>
          <Block id="coin" n="03" title="Your coin">
            <p>It is a standard pump.fun coin: it starts on the bonding curve and trades on pump.fun and everywhere that lists pump.fun coins. Your page has its own buy and sell panel, which asks pump.fun for the swap and hands it to your wallet.</p>
            <ul>
              <li>The <b>name and ticker are permanent</b> once the coin exists.</li>
              <li>You can <b>buy some of your own coin</b> in the launch transaction. It is optional.</li>
              <li>Creating a coin costs a small Solana network fee, paid by your wallet.</li>
              <li>One coin per person. Tickers are unique on PeoplePad.</li>
            </ul>
          </Block>
          <Block id="fees" n="04" title="Fees">
            <p>pump.fun charges a fee on trades and pays part of it to the coin's creator. <b>Because your wallet is the creator, that fee is yours by default.</b> pump.fun sets the rate, and it changes with the coin's market cap.</p>
            <h3>Three choices</h3>
            <ul>
              <li><b>To me.</b> Creator fees go to your wallet{platform ? `, less the ${pct(platform)} PeoplePad share below` : ''}.</li>
              <li><b>Share.</b> Only if someone invited you: you may give them up to {pct(MAX_LAUNCHER_BPS)}. You set the number. They cannot.</li>
              <li><b>Cashback.</b> A pump.fun launch setting that pays the fees back to traders instead of you. It is fixed at launch.</li>
            </ul>
            <h3>How the split is enforced</h3>
            <p>A split is written into pump.fun's fee sharing program in a second transaction that only the creator wallet can sign. It can be set once. Until you sign it, every creator fee goes to your wallet.</p>
            <p>{platform ? <>PeoplePad's share is <b>{pct(platform)} of creator fees</b>, paid on-chain to the treasury wallet shown on the home page. It is part of the split you sign, so you see it in your wallet before approving.</> : <>PeoplePad takes <b>no share</b> of creator fees on this deployment.</>} PeoplePad adds no fee to trades.</p>
          </Block>
          <Block id="rules" n="05" title="Rules">
            <ul>
              <li><b>Only you can tokenize you.</b> There is no way to create a page, image, model or coin for someone else.</li>
              <li><b>Adults only.</b> Photos are checked for one clothed adult, taken live rather than from a screen or a print.</li>
              <li><b>Invitations carry nothing.</b> Inviting someone creates a link for one X handle. Nothing about them exists until the owner of that X account signs in and accepts. They can decline, and nothing is created.</li>
              <li><b>Reports are read by a person.</b> Every page has a report link. Pages that are not the real person are taken down.</li>
            </ul>
          </Block>
          <Block id="data" n="06" title="Your data">
            <ul>
              <li>Location and camera details are stripped from photos before they are stored.</li>
              <li>Your source photos are private, visible only to you, and deleted when your page goes live.</li>
              <li>Generated images and your 3D double are public on your page. The coin picture is also public on pump.fun.</li>
              <li><b>Withdraw</b> removes your page, images and 3D double from PeoplePad. A coin that already exists on Solana cannot be deleted by anyone.</li>
            </ul>
          </Block>
          <Block id="soon" n="07" title="Not live yet">
            <p>These are planned and marked as locked on the site. None of them work today:</p>
            <ul>
              <li>Live streams from your page</li>
              <li>Human bonus for verified real-person creators</li>
              <li>Identity and documents</li>
              <li>Salary streams</li>
              <li>Fees routed to an X handle before that person has a wallet</li>
              <li>Missions, brand deals and treasury-sponsored launches</li>
            </ul>
          </Block>
          <Block id="risk" n="08" title="Risks">
            <p>A coin with your name on it is public and permanent. Its price can go to zero, and other people decide what it trades at. PeoplePad is a tool, not an exchange, a broker or an adviser, and nothing here is financial advice. Check what the law says where you live before you launch or trade.</p>
            <Link to="/tokenize" className="press cta-hero mt-2 min-h-14 w-fit px-7 text-[16px]">Start my scan<ArrowRight className="size-5 opacity-70" /></Link>
          </Block>
        </div>
      </div>
    </div>
  );
}
