import { GrimixDemo } from '@/components/GrimixDemo';
import { LangProvider } from '@/components/LangProvider';
import { LaunchVideo } from '@/components/LaunchVideo';
import {
  Footer,
  Header,
  Hero,
  HowItWorks,
  Quickstart,
  Security,
  UnderTheHood,
} from '@/components/Sections';
import { highlightSnippets } from '@/lib/highlight';

export default async function HomePage() {
  // Runs at build time only (static export): the browser gets the finished HTML.
  const highlighted = await highlightSnippets();
  return (
    <LangProvider>
      <div className="page" id="top">
        <Header />
        <main>
          <div className="stage">
            <Hero />
            <div className="stage__live">
              <GrimixDemo />
            </div>
          </div>
          <LaunchVideo />
          <HowItWorks />
          <UnderTheHood />
          <Quickstart highlighted={highlighted} />
          <Security />
        </main>
        <Footer />
      </div>
    </LangProvider>
  );
}
