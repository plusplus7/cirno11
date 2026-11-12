import { useEffect, useRef, useState } from 'react';
const scenery = new URL('./assets/home-window-pan.webp', import.meta.url).href;
const blink = new URL('./assets/home-wolf-blink.webp', import.meta.url).href;
/** A standalone homepage illustration: never imports the room or its content. */
export default function HomeCarriageMotion() {
  const ref = useRef<SVGSVGElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    let active = true;
    let visible = false;
    const images = [scenery, blink].map((src) => {
      const image = new Image();
      image.src = src;
      return image;
    });
    void Promise.all(images.map((image) => image.decode()))
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {});
    const update = () => {
      if (active) setPaused(document.hidden || !visible);
    };
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting || false;
      update();
    });
    if (ref.current) observer.observe(ref.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return (
    <svg
      ref={ref}
      className="home-carriage-motion"
      viewBox="0 0 1672 941"
      aria-hidden="true"
      data-ready={ready}
      data-paused={paused}
    >
      <defs>
        <clipPath id="home-carriage-window">
          <path d="M0 0 H1226 V187 L1219 192 L1226 194 V201 Q1225 209 1216 216 L1207 223 L1214 224 L1222 222 Q1217 234 1215 246 L1218 246 L1223 242 V268 L1224 275 L1223 282 Q1220 288 1210 293 L1193 299 L1174 305 Q1168 308 1172 318 L1179 327 Q1183 343 1202 351 Q1203 368 1219 375 L1226 378 V438 C1226 481 1210 503 1176 514 C900 587 360 714 0 803 Z" />
        </clipPath>
        <radialGradient id="home-eye-feather">
          <stop offset="55%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </radialGradient>
        <mask id="home-eye-mask">
          <ellipse cx="1276" cy="284" rx="48" ry="41" fill="url(#home-eye-feather)" />
        </mask>
      </defs>
      <g clipPath="url(#home-carriage-window)">
        <g className="home-window-pan">
          <image href={scenery} width="2508" height="941" preserveAspectRatio="xMidYMid slice" />
        </g>
      </g>
      <image
        className="home-wolf-blink"
        href={blink}
        x="1218"
        y="234"
        width="116"
        height="100"
        mask="url(#home-eye-mask)"
      />
    </svg>
  );
}
