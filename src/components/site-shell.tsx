"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, X, Pause, Play } from "lucide-react";
import { Brand } from "./brand";

const navigation = [
  ["Platform", "#product"],
  ["How it works", "#workflow"],
  ["For your firm", "#firms"],
  ["FAQs", "#faq"],
];

export function SiteShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [systemReduced, setSystemReduced] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setPaused(media.matches);
      setSystemReduced(media.matches);
    };
    sync();
    media.addEventListener("change", sync);
    if (media.matches || !("IntersectionObserver" in window))
      return () => media.removeEventListener("change", sync);
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    root.current?.querySelectorAll("[data-reveal]").forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight)
        el.classList.add("reveal-ready");
      observer.observe(el);
    });
    return () => {
      observer.disconnect();
      media.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menuOpen]);

  return (
    <div ref={root} className={`site-shell${paused ? " motion-paused" : ""}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="header">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map(([name, href]) => (
            <a key={href} href={href}>
              {name}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="motion-toggle"
            disabled={systemReduced}
            onClick={() => setPaused(!paused)}
            aria-label={
              systemReduced
                ? "Animation disabled by your system motion preference"
                : paused
                  ? "Play background animation"
                  : "Pause background animation"
            }
            title={
              systemReduced
                ? "Reduced motion is enabled in your system settings"
                : paused
                  ? "Play animation"
                  : "Pause animation"
            }
          >
            {paused && !systemReduced ? (
              <Play size={17} />
            ) : (
              <Pause size={17} />
            )}
          </button>
          <a className="button button-dark header-cta" href="#product">
            Explore Qudio
          </a>
          <button
            ref={menuButton}
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        <nav
          id="mobile-navigation"
          className="mobile-nav"
          aria-label="Mobile navigation"
          hidden={!menuOpen}
        >
          {navigation.map(([name, href]) => (
            <a key={href} href={href} onClick={() => setMenuOpen(false)}>
              {name}
            </a>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
