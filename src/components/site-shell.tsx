"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { Brand } from "./brand";

const navigation = [
  ["Platform", "#product"],
  ["How it works", "#workflow"],
  ["For your firm", "#firms"],
  ["FAQs", "#faq"],
];

export function SiteShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches || !("IntersectionObserver" in window)) return;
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
    const ambient = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.setAttribute("data-motion-visible", String(entry.isIntersecting));
      });
    }, { rootMargin: "80px 0px" });
    root.current?.querySelectorAll("main > section").forEach((section) => {
      section.setAttribute("data-motion-visible", "false");
      ambient.observe(section);
    });
    return () => {
      observer.disconnect();
      ambient.disconnect();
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
    <div ref={root} className="site-shell">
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
          <a className="header-sign-in" href="/login">
            Sign in
          </a>
          <a className="button button-dark header-cta" href="/register">
            Get started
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
          <a href="/login" onClick={() => setMenuOpen(false)}>
            Sign in
          </a>
          <a href="/register" onClick={() => setMenuOpen(false)}>
            Create account
          </a>
        </nav>
      </header>
      {children}
    </div>
  );
}
