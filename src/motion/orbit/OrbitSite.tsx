"use client";

import { useSmoothScroll } from "../engine";
import { ProblemScene } from "../scenes/ProblemScene";
import { MethodScene } from "../scenes/MethodScene";
import { PracticeScene } from "../scenes/PracticeScene";
import { GuidesScene } from "../scenes/GuidesScene";
import { ContactScene } from "../scenes/ContactScene";
import OrbitHero from "./OrbitHero";
import OrbitFlight from "./scene-02/OrbitFlight";
import { Finale } from "./finale/Finale";
import closing from "./finale/closing.module.css";
import styles from "./orbit.module.css";

// Disable to keep the orbit home with its original first-consultation section.
const useScene02 = true;
const useScene03 = true;
const useFinale = true;

export default function OrbitSite() {
  useSmoothScroll();
  const withMethod = useScene02 && useScene03;
  return (
    <div className="motion-site relative overflow-x-clip">
      <main>
        {useScene02 ? <OrbitFlight withMethod={withMethod} /> : <OrbitHero />}
        {!withMethod && <div aria-hidden="true" className={styles.horizon} />}
        {!useScene02 && <ProblemScene />}
        {!withMethod && <MethodScene />}
        <PracticeScene orbit={useFinale} />
        <GuidesScene className={useFinale ? closing.library : undefined} />
      </main>
      {useFinale ? <Finale /> : <ContactScene />}
    </div>
  );
}
