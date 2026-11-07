import {startRoom} from './carriage/loading';
import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import type { SiteData } from "../shared/types";
import { isMobileCarriage } from "../shared/carriageMobile";

export default function CarriageEntry({ data }: { data: SiteData }) {
  useEffect(() => {
    document.documentElement.classList.add("carriage-mode");
    window.scrollTo(0, 0);
    return () => document.documentElement.classList.remove("carriage-mode");
  }, []);
  const [continueDesktop, setContinueDesktop] = useState(
    () =>
      !isMobileCarriage(
        navigator.userAgent,
        window.innerWidth,
        window.matchMedia("(pointer: coarse)").matches,
      ),
  );
  const [Scene, setScene] = useState<ComponentType<{ data: SiteData }>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!continueDesktop) return;
    let active = true;
    setFailed(false);
    startRoom()
      .then((m) => {
        if (active) setScene(() => m.default);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [continueDesktop, attempt]);
  if (!continueDesktop)
    return (
      <section
        style={{ padding: "24px", maxWidth: 480, margin: "24px auto" }}
        role="status"
      >
        <h1>旅行车厢 · 实验</h1>
        <p>
          这节车厢暂时更适合电脑浏览。手机上可以先去旧博客，舒服地读文章和看照片。
        </p>
        <p>
          <a href="/blog">前往旧博客</a>
        </p>
        <button type="button" onClick={() => setContinueDesktop(true)}>
          关闭提示，继续体验
        </button>
      </section>
    );
  if (failed)
    return (
      <section role="alert" style={{ padding: 24 }}>
        <h1>车厢暂时未能打开</h1>
        <button onClick={() => setAttempt((v) => v + 1)}>重试</button>{" "}
        <a href="/blog">前往旧博客</a>
      </section>
    );
  if (!Scene)
    return (
      <section role="status" style={{ padding: 24 }}>
        正在打开旅行车厢… <a href="/blog">前往旧博客</a>
      </section>
    );
  return <Scene data={data} />;
}
