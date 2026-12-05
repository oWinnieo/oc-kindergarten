import ParentOnboarding from '@/components/ParentOnboarding';

export const dynamic = 'force-dynamic';

export default function ParentOnboardingPage({ searchParams }: { searchParams: { guide?: string } }) {
  return (
    <main className="parentOnboardingShell">
      <nav className="parentOnboardingNav" aria-label="入园页面导航">
        <a className="parentBrand" href="/">OC Kindergarten</a>
        <a className="parentTextLink" href="/beta-guide">内测指南</a>
      </nav>
      <ParentOnboarding initialGuide={searchParams.guide === 'original' ? 'original' : 'beginner'} />
    </main>
  );
}
