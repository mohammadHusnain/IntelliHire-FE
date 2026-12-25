import { useEffect, useId, useRef, useState } from "react";
import { Maximize } from "lucide-react";
import tall from "@/assets/film/tall.mp4";
import tallPoster from "@/assets/film/tall.webp";
import wide from "@/assets/film/wide.mp4";
import widePoster from "@/assets/film/wide.webp";
import useInView from "@/hooks/useInView";
import useMedia from "@/hooks/useMedia";
import useReducedMotion from "@/hooks/useReducedMotion";
import PauseButton from "./PauseButton";
import PillButton from "./PillButton";

// Made by film/render.mjs. The tall one is laid out for phones, so its words stay readable there.
const CUTS = {
  wide: { film: wide, poster: widePoster },
  tall: { film: tall, poster: tallPoster },
};

const STORY =
  "A company writes a new role, Frontend Developer, and publishes it. CVs arrive and every one is read. One CV scores 90, half from fixed rules and half from an AI review. Five applicants are put in order. The AI holds the screening and the technical interview. One report joins the three results into a score of 85. A person looks at it and chooses Selected. Candidates can practise for 34 roles first. The film ends on the IntelliHire logo. It has no sound.";

/**
 * The 30-second product film. Nothing is downloaded until it is close to the screen. It plays while it is seen,
 * unless the visitor stopped it, asked for less movement, or saves data; then it waits behind its poster.
 */
export default function ProductFilm() {
  const [near, isNear] = useInView({ threshold: 0, rootMargin: "50% 0px" });
  const [frame, inView] = useInView({ threshold: 0.3, once: false });
  const { film, poster } = CUTS[useMedia("(max-width: 639px)") ? "tall" : "wide"];
  const waits = useReducedMotion() || Boolean(navigator.connection?.saveData);
  const [choice, setChoice] = useState(null); // "play" or "pause", once the visitor has chosen
  const [part, setPart] = useState(0);
  const video = useRef(null);
  const story = useId();
  const playing = choice ? choice === "play" : !waits;

  useEffect(() => {
    if (!isNear) return;
    if (!inView || !playing) video.current.pause();
    // A browser may refuse to start a film by itself. Then the visitor gets the button.
    else video.current.play()?.catch((e) => { if (e.name === "NotAllowedError") setChoice("pause"); });
  }, [isNear, inView, playing, film]);

  // The browser's own controls, only while the film fills the screen. Afterwards ours say what they did.
  useEffect(() => {
    const player = video.current;
    const change = () => {
      player.controls = document.fullscreenElement === player;
      if (!player.controls) setChoice(player.paused ? "pause" : "play");
    };
    player.addEventListener("fullscreenchange", change);
    return () => player.removeEventListener("fullscreenchange", change);
  }, [film]);

  const fullScreen = () => {
    const player = video.current;
    player.currentTime = 0;
    setChoice("play");
    if (player.requestFullscreen) player.requestFullscreen().catch(() => {});
    else player.webkitEnterFullscreen?.(); // iPhone
  };

  return (
    <div ref={near} className="lp-film">
      <div ref={frame} className="absolute inset-0">
        <video
          ref={video}
          key={film}
          src={isNear ? film : undefined}
          poster={isNear ? poster : undefined}
          preload="none"
          muted
          loop
          playsInline
          disablePictureInPicture
          aria-label="IntelliHire in 30 seconds"
          aria-describedby={story}
          onClick={() => setChoice(playing ? "pause" : "play")}
          onTimeUpdate={(e) => setPart(e.currentTarget.currentTime / e.currentTarget.duration || 0)}
        />
      </div>
      <p id={story} className="sr-only">{STORY}</p>
      <span aria-hidden="true" className="lp-film-part" style={{ transform: `scaleX(${part})` }} />
      {!playing && part === 0 && (
        <PillButton onClick={() => setChoice("play")} className="absolute bottom-4 left-4">Watch the film, 30 seconds</PillButton>
      )}
      <div className="lp-film-controls">
        <PauseButton paused={!playing} onToggle={() => setChoice(playing ? "pause" : "play")} what="the film" />
        <button type="button" onClick={fullScreen} aria-label="Watch the film full screen" className="lp-pause">
          <Maximize size={14} strokeWidth={2} aria-hidden />
        </button>
      </div>
    </div>
  );
}
