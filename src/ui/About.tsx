import { useEffect, useRef } from 'react';
import type { Stats as Data } from '../game/storage';
import type { Texts } from '../i18n';
import { Legend } from './Legend';
import { Stats } from './Stats';

export function About({ stats, t, onClose }: { stats: Data; t: Texts; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal?.(), []);

  return (
    <dialog ref={dialog} className="about" aria-label={t.about} onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <div>
        <button type="button" className="close" aria-label={t.close} onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <p>{t.rules}</p>
        <Legend t={t} />
        <p>{t.common}</p>
        <p>{t.help}</p>
        <h2>{t.stats}</h2>
        <Stats stats={stats} t={t} />
        <h2>{t.credits}</h2>
        <ul>
          <li><a href="http://www.lexique.org/">Lexique 3.83</a>, Boris New &amp; Christophe Pallier, CC BY-SA 4.0</li>
          <li><a href="https://grammalecte.net/">Grammalecte 7.7</a>, Olivier R., MPL 2.0</li>
          <li><a href="http://wordlist.aspell.net/">SCOWL 2020.12.07</a>, Kevin Atkinson</li>
          <li><a href="https://threejs.org/">three.js</a>, MIT</li>
          <li><a href="https://github.com/ateliertriay/bricolage">Bricolage Grotesque</a>, Mathieu Triay, OFL 1.1</li>
          <li><a href="https://www.axelcroize-webdev.fr/">Axel Croizé</a>, <a href="https://github.com/Tolexia/react-wordle">GitHub</a></li>
        </ul>
        <p><a href="./licences.txt">{t.licences}</a></p>
      </div>
    </dialog>
  );
}
