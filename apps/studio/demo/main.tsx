import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import './demo.css';
import { Section } from './Section';
import { scenes } from './scenes';
import { Film } from './Film';

function Page() {
  const all = useMemo(scenes, []);
  const hero = all.find((s) => s.id === 'beach') ?? all[0];
  const rest = all.filter((s) => s !== hero);
  return (
    <>
      <header className="top">
        <a className="top-mark" href="/demo/">glass</a>
        <nav className="top-links">
          <a href="/">Studio</a>
          <a href="/demo/controls/">Controls</a>
        </nav>
      </header>
      <main>
        <h1 className="sr">Glass</h1>
        <Section def={hero} hero />
        {rest.map((s) => (
          <Section key={s.id} def={s} />
        ))}
      </main>
      <footer className="foot">
        <span className="top-mark">glass</span>
        <nav className="top-links">
          <a href="/">Studio</a>
          <a href="/demo/controls/">Controls</a>
        </nav>
      </footer>
    </>
  );
}

const film = new URLSearchParams(location.search).get('film') === '1';
if (film) document.documentElement.classList.add('is-film');
createRoot(document.getElementById('root')!).render(film ? <Film /> : <StrictMode><Page /></StrictMode>);
