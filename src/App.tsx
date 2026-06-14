import { useState } from "react";
import Intro from "./components/Intro";
import RepoGrid from "./components/RepoGrid";

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  return showIntro ? (
    <Intro onDone={() => setShowIntro(false)} />
  ) : (
    <RepoGrid onReplayIntro={() => setShowIntro(true)} />
  );
}
