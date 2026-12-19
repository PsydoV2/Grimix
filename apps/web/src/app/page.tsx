import { GrimixDemo } from '@/components/GrimixDemo';
import { LangProvider } from '@/components/LangProvider';
import {
  Footer,
  Header,
  Hero,
  HowItWorks,
  Quickstart,
  Security,
  UnderTheHood,
} from '@/components/Sections';

export default function HomePage() {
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
          <HowItWorks />
          <UnderTheHood />
          <Quickstart />
          <Security />
        </main>
        <Footer />
      </div>
    </LangProvider>
  );
}
