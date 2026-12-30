"""Build the word lists shipped with the game, from three credited sources.

Usage: npm run words   (downloads about 39 MB into word-sources/ the first time)

Answers are common dictionary entries (what the game can draw).
Accepted words are every known form (what the player can type).
Answers for French derive from Lexique 3.83 (CC BY-SA 4.0), accepted French
words from Grammalecte 7.7 (MPL 2.0), and English lists from SCOWL.
They are written to separate files because their licences differ.
"""
import collections
import csv
import glob
import io
import os
import re
import tarfile
import unicodedata
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = os.path.join(ROOT, 'word-sources')
OUT = os.path.join(ROOT, 'src', 'words')
LENGTHS = range(4, 11)
PLAYABLE = re.compile(r'[a-z]{4,10}')
MIN_FREQUENCY = 1  # per million, in both film subtitles and books

URLS = {
    'lexique.tsv': 'http://www.lexique.org/databases/Lexique383/Lexique383.tsv',
    'grammalecte.zip': 'https://grammalecte.net/dic/lexique-grammalecte-fr-v7.7.zip',
    'scowl.tar.gz': 'https://downloads.sourceforge.net/project/wordlist/SCOWL/2020.12.07/scowl-2020.12.07.tar.gz',
}


def source(name):
    path = os.path.join(SOURCES, name)
    if not os.path.exists(path):
        os.makedirs(SOURCES, exist_ok=True)
        print('downloading', name)
        urllib.request.urlretrieve(URLS[name], path)
    return path


def fold(word):
    """Letters as typed on the grid: no accent, no ligature."""
    word = word.replace('œ', 'oe').replace('æ', 'ae')
    return ''.join(c for c in unicodedata.normalize('NFD', word) if unicodedata.category(c) != 'Mn')


def excluded(lang):
    with open(os.path.join(ROOT, 'scripts', f'excluded-{lang}.txt'), encoding='utf8') as f:
        return {line.strip() for line in f if line.strip() and not line.startswith('#')}


def french():
    accepted = set()
    with zipfile.ZipFile(source('grammalecte.zip')) as z:
        name = next(n for n in z.namelist() if n.startswith('lexique-grammalecte'))
        for line in io.TextIOWrapper(z.open(name), encoding='utf8'):
            cells = line.split('\t')
            # Lower case only: leaves out proper nouns and acronyms.
            if len(cells) > 9 and cells[2] == cells[2].lower() and PLAYABLE.fullmatch(fold(cells[2])):
                accepted.add(fold(cells[2]))

    films, books = collections.Counter(), collections.Counter()
    spellings, kinds = collections.defaultdict(set), collections.defaultdict(set)
    with open(source('lexique.tsv'), encoding='utf8') as f:
        for row in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            word = fold(row['ortho'])
            if not PLAYABLE.fullmatch(word):
                continue
            films[word] += float(row['freqfilms2'])
            books[word] += float(row['freqlivres'])
            if row['islem'] == '1':
                kinds[word].add(row['cgram'])
                spellings[word].add(row['ortho'])

    def is_answer(word):
        if word not in accepted or not kinds[word] & {'NOM', 'ADJ', 'VER', 'ADV'}:
            return False
        if min(films[word], books[word]) < MIN_FREQUENCY:
            return False
        # Feminine participles listed as rare nouns ("relevée").
        participle = word.endswith('ee') and word[:-1] in films
        return not participle or max(films[word], books[word]) >= 5

    banned = excluded('fr')
    answers = {w: '/'.join(sorted(spellings[w])) for w in kinds if is_answer(w) and w not in banned}
    return answers, accepted


def english():
    folder = os.path.join(SOURCES, 'scowl')
    if not os.path.isdir(folder):
        with tarfile.open(source('scowl.tar.gz')) as tar:
            tar.extractall(folder, filter='data')

    def words(max_size):
        found = set()
        for path in glob.glob(f'{folder}/*/final/*-words.*'):
            region, size = os.path.basename(path).split('-')[0], int(path.rsplit('.', 1)[1])
            if region in ('english', 'american', 'british') and size <= max_size:
                with open(path, encoding='latin1') as f:
                    found.update(f.read().split())
        return found

    known = words(50)

    def is_inflected(w):
        if w.endswith(('ss', 'us', 'is')):
            return False
        stems = []
        if w.endswith('s'):
            stems += [w[:-1]]
        if w.endswith('es'):
            stems += [w[:-2]]
        if w.endswith(('ies', 'ied')):
            stems += [w[:-3] + 'y']
        if w.endswith('ed'):
            stems += [w[:-1], w[:-2]] + ([w[:-3]] if w[-3] == w[-4] else [])
        if w.endswith('ing'):
            stems += [w[:-3], w[:-3] + 'e'] + ([w[:-4]] if len(w) > 4 and w[-4] == w[-5] else [])
        return any(len(s) >= 3 and s in known for s in stems)

    banned = excluded('en')
    answers = {w: w for w in words(20) if PLAYABLE.fullmatch(w) and not is_inflected(w) and w not in banned}
    return answers, {w for w in words(70) if PLAYABLE.fullmatch(w)}


def front_code(words):
    """Replace the letters shared with the previous word by their count."""
    lines, previous = [], ''
    for word in words:
        shared = len(os.path.commonprefix([previous, word]))
        lines.append(f'{shared}{word[shared:]}')
        previous = word
    return lines


for lang, build in (('fr', french), ('en', english)):
    answers, accepted = build()
    for n in LENGTHS:
        drawn = [answers[w] for w in sorted(answers) if len(w) == n]
        typed = front_code(sorted(w for w in accepted if len(w) == n))
        for kind, lines in (('answers', drawn), ('accepted', typed)):
            with open(os.path.join(OUT, f'{lang}-{n}.{kind}.txt'), 'w', encoding='utf8', newline='\n') as f:
                f.write('\n'.join(lines) + '\n')
        print(lang, n, len(drawn), 'answers', len(typed), 'accepted')
