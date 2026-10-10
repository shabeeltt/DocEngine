import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Features from "./components/Features";
import Formats from "./components/Formats";
import CtaBanner from "./components/CtaBanner";
import Footer from "./components/Footer";
import ScrollManager from "./components/ScrollManager";

// root landing page assembled from modular components
export default function Home() {
  return (
    <div className="min-h-screen bg-page text-primary flex flex-col font-sans">
      <ScrollManager />
      <Navbar />
      <main className="flex-1 flex flex-col">
        <Hero />
        <Features />
        <Formats />
        <CtaBanner />
      </main>
      <Footer />
    </div>
  );
}
