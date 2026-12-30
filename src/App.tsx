import { useEffect, useState } from 'react';
import { loadSettings, loadStats, saveSettings, type Settings } from './game/storage';
import { LENGTHS, loadAnswers } from './game/words';
import { texts } from './i18n';
import { About } from './ui/About';
import { Round } from './ui/Round';

type Words = { key: string; answers: Map<string, string> };

export function App() {
  const [settings, setSettings] = useState(() => loadSettings(navigator.language));
  const [stats, setStats] = useState(loadStats);
  const [words, setWords] = useState<Words | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [about, setAbout] = useState(false);
  const { lang, length, sound } = settings;
  const t = texts[lang];
  const key = `${lang}-${length}`;

  const change = (part: Partial<Settings>) => {
    const next = { ...settings, ...part };
    setSettings(next);
    saveSettings(next);
  };

  useEffect(() => {
    let current = true;
    setFailed(false);
    loadAnswers(lang, length).then(
      (answers) => current && setWords({ key: `${lang}-${length}`, answers }),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [lang, length, attempt]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `Tamis · ${t.tagline}`;
  }, [lang, t]);

  return (
    <div
      className="app"
      // A click leaves the focus alone, so that Enter still submits the word. Tab reaches every button.
      onMouseDown={(event) => (event.target as Element).closest('button') && event.preventDefault()}
    >
      <header>
        <h1>Tamis</h1>
        <p className="tagline">{t.tagline}</p>
        <div className="tools">
          <button type="button" lang={lang === 'fr' ? 'en' : 'fr'} aria-label={`${lang === 'fr' ? 'EN' : 'FR'}: ${t.switchTo}`} title={t.switchTo} onClick={() => change({ lang: lang === 'fr' ? 'en' : 'fr' })}>
            {lang === 'fr' ? 'EN' : 'FR'}
          </button>
          <button type="button" aria-label={sound ? t.soundOff : t.soundOn} title={sound ? t.soundOff : t.soundOn} onClick={() => change({ sound: !sound })}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9.5h4l5-4v13l-5-4H4z" />
              <path d={sound ? 'M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11' : 'M17 9.5l5 5m0-5l-5 5'} />
            </svg>
          </button>
          <button type="button" aria-label={t.about} title={t.about} onClick={() => setAbout(true)}>?</button>
        </div>
        <fieldset className="lengths">
          <legend>{t.length}</legend>
          {LENGTHS.map((n) => (
            <label key={n}>
              <input type="radio" name="length" value={n} checked={n === length} onChange={() => change({ length: n })} aria-label={t.letters(n)} />
              <span aria-hidden="true">{n}</span>
            </label>
          ))}
        </fieldset>
      </header>
      {words?.key === key ? (
        <Round key={key} settings={settings} answers={words.answers} stats={stats} onStats={setStats} t={t} />
      ) : (
        <main className="waiting" role="status">
          {failed ? (
            <>
              <p>{t.offline}</p>
              <button type="button" className="primary" onClick={() => setAttempt(attempt + 1)}>{t.retry}</button>
            </>
          ) : (
            <p>{t.loading}</p>
          )}
        </main>
      )}
      {about && <About stats={stats} t={t} onClose={() => setAbout(false)} />}
    </div>
  );
}
