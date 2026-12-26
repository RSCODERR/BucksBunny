import React, { Suspense, lazy, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ChevronDown,
  ShieldCheck,
} from 'lucide-react';
import type { FeatureSceneKind } from '../components/landing/featureModels';
import { useTheme } from '../utils/theme';

// The 3D code is large, so the page text shows first and the scenes follow
const BillTearCanvas = lazy(() =>
  import('../components/landing/BillTearCanvas').then((m) => ({ default: m.BillTearCanvas }))
);
const FeatureScene = lazy(() =>
  import('../components/landing/FeatureScene').then((m) => ({ default: m.FeatureScene }))
);

gsap.registerPlugin(ScrollTrigger);

interface LandingPageProps {
  onGetStarted: () => void;
  onSignIn: () => void;
}

const DISPLAY_FONT: React.CSSProperties = {
  fontFamily: '"Fraunces", Georgia, serif',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onGetStarted,
  onSignIn,
}) => {
  const { isDark } = useTheme();
  const stageRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<number>(0);

  const beat1Ref = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const beat2Ref = useRef<HTMLDivElement>(null);
  const beat2CardRef = useRef<HTMLDivElement>(null);
  const beat3LeftRef = useRef<HTMLDivElement>(null);
  const beat3RightRef = useRef<HTMLDivElement>(null);
  const beat4Ref = useRef<HTMLDivElement>(null);
  const beat4CardRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const prefersReducedMotion =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // The stage is one screen tall in this case and keeps showing the intact bill
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.45,
          onUpdate: (self) => {
            progressRef.current = self.progress;
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${self.progress})`;
            }
          },
        },
      });

      // Beat 1: Left-aligned editorial hero slides away cleanly as bill glides to center
      tl.to(
        beat1Ref.current,
        { opacity: 0, x: -32, pointerEvents: 'none', duration: 0.2, ease: 'power2.in' },
        0.04
      );
      tl.to(
        scrollHintRef.current,
        { opacity: 0, y: 10, duration: 0.14, ease: 'power2.out' },
        0.02
      );

      // Beat 2: Mid-tear headline rises near top edge (never over receipt items)
      tl.fromTo(
        beat2Ref.current,
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.18, ease: 'power2.out' },
        0.24
      );
      tl.to(
        beat2Ref.current,
        { opacity: 0, y: -18, duration: 0.1, ease: 'power2.in' },
        0.44
      );

      // Beat 3: Separated left & right halves reveal split clarity at bottom flanks
      tl.fromTo(
        beat3LeftRef.current,
        { opacity: 0, x: -28, y: 14 },
        { opacity: 1, x: 0, y: 0, duration: 0.18, ease: 'power2.out' },
        0.54
      );
      tl.fromTo(
        beat3RightRef.current,
        { opacity: 0, x: 28, y: 14 },
        { opacity: 1, x: 0, y: 0, duration: 0.18, ease: 'power2.out' },
        0.58
      );
      tl.to(
        [beat3LeftRef.current, beat3RightRef.current],
        { opacity: 0, y: -18, duration: 0.08, ease: 'power2.in' },
        0.74
      );

      // Beat 4: Final calm CTA centered between the pushed-back torn halves
      tl.fromTo(
        beat4Ref.current,
        { opacity: 0, scale: 0.96, y: 20 },
        { opacity: 1, scale: 1, y: 0, pointerEvents: 'auto', duration: 0.18, ease: 'power2.out' },
        0.82
      );
    }, stage);

    return () => ctx.revert();
  }, []);

  const features: { scene: FeatureSceneKind; span: string; title: string; description: string }[] = [
    {
      scene: 'split',
      span: 'lg:col-span-7',
      title: 'Fair Bill Splitting',
      description:
        'Split equally, by custom amounts, or by percentage. Everyone sees what they owe with no awkward reminders.',
    },
    {
      scene: 'share',
      span: 'lg:col-span-5',
      title: 'True Personal Spending',
      description:
        'Paid ₹1,400 for dinner with a friend? Your ledger and budgets count your ₹700 share, not the entire bill.',
    },
    {
      scene: 'budget',
      span: 'lg:col-span-5',
      title: 'Monthly Budget Planning',
      description:
        'Set one monthly limit, review category allocations based on your history, and adjust every rupee before saving.',
    },
    {
      scene: 'quick',
      span: 'lg:col-span-7',
      title: 'Quick Add in One Tap',
      description:
        'Save up to 5 daily buys like milk, coffee, or metro fare and log them straight from your dashboard in one tap.',
    },
  ];

  return (
    <div className="w-full bg-[#F6F8F7] text-[#141C17]">
      {/* Scroll-Driven 3D Paper Bill Stage */}
      <div ref={stageRef} className="relative h-[360vh] sm:h-[400vh] motion-reduce:h-screen w-full">
        <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center">
          {/* Thin top scroll progress line */}
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-transparent z-30">
            <div
              ref={progressBarRef}
              className="h-full bg-[#1B6E4A] origin-left"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>

          {/* 3D WebGL Torn Receipt Canvas */}
          <div className="absolute inset-0 z-10">
            <Suspense fallback={null}>
              <BillTearCanvas
                progressRef={progressRef}
                isDark={isDark}
                heroCopyRef={heroCopyRef}
                tearCardRef={beat2CardRef}
                shareCardRef={beat3LeftRef}
                signUpCardRef={beat4CardRef}
              />
            </Suspense>
          </div>

          {/* Beat 1: Editorial Left Column Hero (keeps copy completely off the 3D receipt) */}
          <div
            ref={beat1Ref}
            className="relative z-20 w-full max-w-6xl mx-auto px-5 sm:px-8 h-full flex flex-col justify-start pt-8 lg:pt-0 lg:justify-center"
          >
            <div ref={heroCopyRef} className="max-w-md max-lg:landscape:max-w-sm lg:max-w-[500px] space-y-5 max-lg:landscape:space-y-3 text-center landscape:text-left lg:text-left mx-auto landscape:mx-0 lg:mx-0">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8E4] text-xs font-semibold text-[#1B6E4A] shadow-2xs">
                <img src="/logo.png" alt="BucksBunny" className="w-4 h-4 object-contain" />
                <span>BucksBunny · Personal Finance</span>
              </div>

              <h1
                style={DISPLAY_FONT}
                className="text-4xl sm:text-5xl lg:text-[62px] font-bold tracking-[-0.025em] text-[#141C17] leading-[1.06]"
              >
                Split the bill,
                <br />
                not the{' '}
                <span className="text-[#1B6E4A]">friendship.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#556159] leading-relaxed max-w-md mx-auto landscape:mx-0 lg:mx-0">
                Track your real monthly spending, split shared expenses fairly, and keep every rupee clear in one calm ledger.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center landscape:justify-start lg:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <span>Get Started Free</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-[#EFF3F1] text-[#141C17] border border-[#D5DDD8] text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  <span>Sign In</span>
                </button>
              </div>
            </div>
          </div>

          {/* Scroll cue positioned cleanly at bottom-left on desktop, bottom-center on mobile */}
          <div
            ref={scrollHintRef}
            className="max-lg:landscape:hidden motion-reduce:hidden whitespace-nowrap absolute bottom-5 left-1/2 -translate-x-1/2 lg:left-8 lg:translate-x-0 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8E4] text-xs font-semibold text-[#556159] shadow-2xs"
          >
            <span>Scroll to tear the bill</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#1B6E4A]" />
          </div>

          {/* Beat 2: Tearing Mid-Scroll Caption docked at bottom so the ripping seam stays clear */}
          <div
            ref={beat2Ref}
            className="opacity-0 pointer-events-none absolute inset-x-0 bottom-8 z-20 max-w-lg mx-auto px-5 text-center"
          >
            <div ref={beat2CardRef} className="bg-white border border-[#E2E8E4] rounded-2xl px-6 py-5 shadow-md space-y-1.5">
              <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#1B6E4A]">
                Automatic Split Math
              </span>
              <h2
                style={DISPLAY_FONT}
                className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141C17]"
              >
                Tear away the guesswork.
              </h2>
              <p className="text-xs sm:text-sm text-[#556159] leading-relaxed">
                Equally, custom amounts, or percentages. BucksBunny separates your cost from what friends owe you.
              </p>
            </div>
          </div>

          {/* Beat 3: Separated Left & Right Callouts */}
          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-20 max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center sm:justify-between gap-3">
            <div
              ref={beat3LeftRef}
              className="opacity-0 w-full max-w-xs bg-white border border-[#E2E8E4] rounded-2xl p-4 sm:p-5 shadow-md space-y-1.5"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6] text-xs font-bold">
                Your Share
              </span>
              <h3 className="text-base font-bold text-[#141C17]">
                Accurate personal budgets
              </h3>
              <p className="text-xs text-[#556159] leading-relaxed">
                Only your share counts toward monthly budgets, so paying for dinner never skews your reports.
              </p>
            </div>

            <div
              ref={beat3RightRef}
              className="opacity-0 w-full max-w-xs bg-white border border-[#E2E8E4] rounded-2xl p-4 sm:p-5 shadow-md space-y-1.5"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#C24141] border border-[#FECACA] text-xs font-bold">
                Friend Dues
              </span>
              <h3 className="text-base font-bold text-[#141C17]">
                Clear repayments
              </h3>
              <p className="text-xs text-[#556159] leading-relaxed">
                Track who owes whom and record repayments without counting settlements as new spending.
              </p>
            </div>
          </div>

          {/* Beat 4: Settled Final Scene Callout */}
          <div
            ref={beat4Ref}
            className="opacity-0 pointer-events-none absolute inset-x-0 z-20 max-w-md mx-auto px-5 text-center"
          >
            <div ref={beat4CardRef} className="bg-white border border-[#E2E8E4] rounded-2xl p-7 shadow-lg space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-5 h-5 text-[#1B6E4A]" />
              </div>
              <div className="space-y-1.5">
                <h2
                  style={DISPLAY_FONT}
                  className="text-2xl sm:text-3xl font-bold text-[#141C17] tracking-tight"
                >
                  Ready for a calmer ledger?
                </h2>
                <p className="text-sm text-[#556159] leading-relaxed">
                  Your own private records, exact paise math, and zero clutter.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B6E4A] hover:bg-[#145639] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>Create Account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF3F1] text-[#141C17] border border-[#E2E8E4] text-sm font-semibold transition-colors cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grounded Product Capabilities Section */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-20 space-y-10">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1B6E4A]">
            What BucksBunny Does
          </p>
          <h2
            style={DISPLAY_FONT}
            className="text-3xl sm:text-4xl font-bold text-[#141C17] tracking-tight"
          >
            Built for everyday money clarity.
          </h2>
          <p className="text-sm sm:text-base text-[#556159] leading-relaxed">
            Every number comes from your real entries and saved splits, calculated accurately on the server and kept strictly separate for each account.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5">
          {features.map(({ scene, span, title, description }) => (
            <div
              key={title}
              data-scene-card
              className={`${span} bg-white border border-[#E2E8E4] rounded-2xl overflow-hidden shadow-xs hover:border-[#CBD5D0] transition-colors`}
            >
              <div className="h-60 lg:h-72 bg-[#EFF3F1]">
                <Suspense fallback={null}>
                  <FeatureScene kind={scene} isDark={isDark} />
                </Suspense>
              </div>
              <div className="p-6 space-y-2">
                <h3 className="text-lg font-bold text-[#141C17]">{title}</h3>
                <p className="text-sm text-[#556159] leading-relaxed">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Final Restrained CTA Band */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pb-20">
        <div
          data-scene-card
          className="bg-[#15241C] border border-[#23352A] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-[1fr_270px] lg:grid-cols-[1fr_380px] items-center"
        >
          <div className="p-8 sm:p-10 lg:p-12 space-y-7">
            <div className="space-y-2 max-w-xl">
              <h2
                style={DISPLAY_FONT}
                className="text-3xl sm:text-4xl font-bold text-white tracking-tight"
              >
                Start tracking your spending today.
              </h2>
              <p className="text-sm sm:text-base text-[#A8B7AE] leading-relaxed">
                Add your first expense, split bills with friends, and stay on top of your monthly budget with BucksBunny.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 whitespace-nowrap rounded-xl bg-[#1B6E4A] hover:bg-[#238559] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center justify-center px-6 py-3 whitespace-nowrap rounded-xl bg-[#1F3D2E] hover:bg-[#2A513E] text-white border border-[#2C483A] text-sm font-semibold transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
          <div className="h-72 md:h-80">
            <Suspense fallback={null}>
              <FeatureScene kind="bunny" isDark={isDark} />
            </Suspense>
          </div>
        </div>
      </section>
    </div>
  );
};
