#!/usr/bin/env python3
"""Import public IMSLP catalogue metadata only; never downloads score files."""
from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src" / "lib" / "imslp-data.json"
API = "https://imslp.org/api.php"
CATEGORIES = [
    ("Category:For clarinet", "无伴奏独奏", "原作"),
    ("Category:For clarinet, piano", "单簧管与钢琴", "原作"),
    ("Category:For clarinet, orchestra", "单簧管与管弦乐队", "原作"),
    ("Category:For 2 clarinets", "室内乐", "原作"),
    ("Category:For clarinet, strings", "室内乐", "原作"),
    ("Category:For clarinet, piano (arr)", "单簧管与钢琴", "改编"),
    ("Category:For 2 clarinets (arr)", "室内乐", "改编"),
    ("Category:For clarinet, strings (arr)", "室内乐", "改编"),
]

# Chinese names are editorial search aliases, not claims of official translations.
COMPOSERS = {
    "Mozart, Wolfgang Amadeus": ("沃尔夫冈·阿玛多伊斯·莫扎特", "Wolfgang Amadeus Mozart", "古典"),
    "Weber, Carl Maria von": ("卡尔·马利亚·冯·韦伯", "Carl Maria von Weber", "浪漫"),
    "Brahms, Johannes": ("约翰内斯·勃拉姆斯", "Johannes Brahms", "浪漫"),
    "Schumann, Robert": ("罗伯特·舒曼", "Robert Schumann", "浪漫"),
    "Beethoven, Ludwig van": ("路德维希·范·贝多芬", "Ludwig van Beethoven", "古典"),
    "Schubert, Franz": ("弗朗茨·舒伯特", "Franz Schubert", "浪漫"),
    "Mendelssohn, Felix": ("费利克斯·门德尔松", "Felix Mendelssohn", "浪漫"),
    "Chopin, Frederic": ("弗雷德里克·肖邦", "Frédéric Chopin", "浪漫"),
    "Bach, Johann Sebastian": ("约翰·塞巴斯蒂安·巴赫", "Johann Sebastian Bach", "巴洛克"),
    "Handel, George Frideric": ("格奥尔格·弗里德里希·亨德尔", "George Frideric Handel", "巴洛克"),
    "Vivaldi, Antonio": ("安东尼奥·维瓦尔第", "Antonio Vivaldi", "巴洛克"),
    "Telemann, Georg Philipp": ("格奥尔格·菲利普·泰勒曼", "Georg Philipp Telemann", "巴洛克"),
    "Haydn, Franz Joseph": ("弗朗茨·约瑟夫·海顿", "Franz Joseph Haydn", "古典"),
    "Hummel, Johann Nepomuk": ("约翰·内波穆克·胡梅尔", "Johann Nepomuk Hummel", "古典"),
    "Krommer, Franz": ("弗朗茨·克罗默尔", "Franz Krommer", "古典"),
    "Krommer, Franz Vincenz": ("弗朗茨·克罗默尔", "Franz Krommer", "古典"),
    "Crusell, Bernhard Henrik": ("伯恩哈德·亨里克·克鲁塞尔", "Bernhard Henrik Crusell", "古典"),
    "Spohr, Louis": ("路易·施波尔", "Louis Spohr", "浪漫"),
    "Molter, Johann Melchior": ("约翰·梅尔希奥·莫尔特", "Johann Melchior Molter", "巴洛克"),
    "Stamitz, Carl": ("卡尔·斯塔米茨", "Carl Stamitz", "古典"),
    "Stamitz, Johann": ("约翰·斯塔米茨", "Johann Stamitz", "古典"),
    "Vanhal, Johann Baptist": ("约翰·巴普蒂斯特·万哈尔", "Johann Baptist Vanhal", "古典"),
    "Hoffmeister, Franz Anton": ("弗朗茨·安东·霍夫迈斯特", "Franz Anton Hoffmeister", "古典"),
    "Devienne, François": ("弗朗索瓦·德维耶纳", "François Devienne", "古典"),
    "Danzi, Franz": ("弗朗茨·丹齐", "Franz Danzi", "古典"),
    "Reicha, Anton": ("安东·雷哈", "Anton Reicha", "古典"),
    "Cambini, Giuseppe": ("朱塞佩·坎比尼", "Giuseppe Cambini", "古典"),
    "Onslow, Georges": ("乔治·翁斯洛", "Georges Onslow", "浪漫"),
    "Reger, Max": ("马克斯·雷格", "Max Reger", "浪漫"),
    "Bruch, Max": ("马克斯·布鲁赫", "Max Bruch", "浪漫"),
    "Gade, Niels": ("尼尔斯·加德", "Niels Gade", "浪漫"),
    "Saint-Saëns, Camille": ("卡米耶·圣-桑", "Camille Saint-Saëns", "浪漫"),
    "Rossini, Gioacchino": ("焦阿基诺·罗西尼", "Gioacchino Rossini", "浪漫"),
    "Donizetti, Gaetano": ("加埃塔诺·多尼采蒂", "Gaetano Donizetti", "浪漫"),
    "Verdi, Giuseppe": ("朱塞佩·威尔第", "Giuseppe Verdi", "浪漫"),
    "Puccini, Giacomo": ("贾科莫·普契尼", "Giacomo Puccini", "浪漫"),
    "Bizet, Georges": ("乔治·比才", "Georges Bizet", "浪漫"),
    "Glinka, Mikhail Ivanovich": ("米哈伊尔·格林卡", "Mikhail Glinka", "浪漫"),
    "Rimsky-Korsakov, Nikolay": ("尼古拉·里姆斯基-科萨科夫", "Nikolai Rimsky-Korsakov", "浪漫"),
    "Tchaikovsky, Pyotr Ilyich": ("彼得·伊里奇·柴可夫斯基", "Pyotr Ilyich Tchaikovsky", "浪漫"),
    "Dvořák, Antonín": ("安东宁·德沃夏克", "Antonín Dvořák", "浪漫"),
    "Nielsen, Carl": ("卡尔·尼尔森", "Carl Nielsen", "20 世纪"),
    "Debussy, Claude": ("克洛德·德彪西", "Claude Debussy", "20 世纪"),
    "Ravel, Maurice": ("莫里斯·拉威尔", "Maurice Ravel", "20 世纪"),
    "Messager, André": ("安德烈·梅萨热", "André Messager", "浪漫"),
    "Rabaud, Henri": ("亨利·拉博", "Henri Rabaud", "20 世纪"),
    "Honegger, Arthur": ("阿蒂尔·奥涅格", "Arthur Honegger", "20 世纪"),
    "Hindemith, Paul": ("保罗·欣德米特", "Paul Hindemith", "20 世纪"),
    "Berg, Alban": ("阿尔班·贝尔格", "Alban Berg", "20 世纪"),
    "Schoenberg, Arnold": ("阿诺德·勋伯格", "Arnold Schoenberg", "20 世纪"),
    "Webern, Anton": ("安东·韦伯恩", "Anton Webern", "20 世纪"),
    "Bartók, Béla": ("贝拉·巴托克", "Béla Bartók", "20 世纪"),
    "Stravinsky, Igor": ("伊戈尔·斯特拉文斯基", "Igor Stravinsky", "20 世纪"),
    "Prokofiev, Sergey": ("谢尔盖·普罗科菲耶夫", "Sergei Prokofiev", "20 世纪"),
    "Shostakovich, Dmitri": ("德米特里·肖斯塔科维奇", "Dmitri Shostakovich", "20 世纪"),
    "Copland, Aaron": ("阿伦·科普兰", "Aaron Copland", "20 世纪"),
    "Bernstein, Leonard": ("伦纳德·伯恩斯坦", "Leonard Bernstein", "20 世纪"),
    "Busoni, Ferruccio": ("费鲁乔·布索尼", "Ferruccio Busoni", "20 世纪"),
    "Zemlinsky, Alexander von": ("亚历山大·冯·策姆林斯基", "Alexander von Zemlinsky", "20 世纪"),
    "Karg-Elert, Sigfrid": ("西格弗里德·卡格-埃勒特", "Sigfrid Karg-Elert", "20 世纪"),
    "Glazunov, Alexander": ("亚历山大·格拉祖诺夫", "Alexander Glazunov", "浪漫"),
    "Villa-Lobos, Heitor": ("海托尔·维拉-洛博斯", "Heitor Villa-Lobos", "20 世纪"),
    "Pierné, Paul": ("保罗·皮埃尔内", "Paul Pierné", "20 世纪"),
    "Canteloube, Joseph": ("约瑟夫·康特卢布", "Joseph Canteloube", "20 世纪"),
    "Ferroud, Pierre-Octave": ("皮埃尔-奥克塔夫·费鲁", "Pierre-Octave Ferroud", "20 世纪"),
    "Ropartz, Guy": ("居伊·罗帕茨", "Guy Ropartz", "20 世纪"),
    "Roussel, Albert": ("阿尔贝·鲁塞尔", "Albert Roussel", "20 世纪"),
    "Enescu, George": ("乔治·埃内斯库", "George Enescu", "20 世纪"),
    "Strauss, Richard": ("理查德·施特劳斯", "Richard Strauss", "20 世纪"),
    "Taffanel, Paul": ("保罗·塔法内尔", "Paul Taffanel", "20 世纪"),
    "Stanford, Charles Villiers": ("查尔斯·维利尔斯·斯坦福", "Charles Villiers Stanford", "浪漫"),
    "Baermann, Heinrich": ("海因里希·贝尔曼", "Heinrich Baermann", "浪漫"),
    "Bärmann, Heinrich Joseph": ("海因里希·约瑟夫·贝尔曼", "Heinrich Joseph Bärmann", "浪漫"),
    "Baermann, Carl": ("卡尔·贝尔曼", "Carl Baermann", "浪漫"),
    "Cavallini, Ernesto": ("埃内斯托·卡瓦利尼", "Ernesto Cavallini", "浪漫"),
    "Gambaro, Vincenzo": ("温琴佐·甘巴罗", "Vincenzo Gambaro", "古典"),
    "Jeanjean, Paul": ("保罗·让让", "Paul Jeanjean", "20 世纪"),
    "Rose, Cyrille": ("西里尔·罗泽", "Cyrille Rose", "浪漫"),
    "Klosé, Hyacinthe Eléonore": ("亚森特·埃莱奥诺尔·克洛泽", "Hyacinthe Eléonore Klosé", "浪漫"),
    "Lefèvre, Jean-Xavier": ("让-格扎维埃·勒费弗尔", "Jean-Xavier Lefèvre", "古典"),
    "Müller, Iwan": ("伊万·米勒", "Iwan Müller", "古典"),
    "Stark, Robert": ("罗伯特·施塔克", "Robert Stark", "浪漫"),
    "Demnitz, Friedrich": ("弗里德里希·德姆尼茨", "Friedrich Demnitz", "浪漫"),
    "Kröpsch, Fritz": ("弗里茨·克勒普施", "Fritz Kröpsch", "20 世纪"),
    "Berr, Friedrich": ("弗里德里希·贝尔", "Friedrich Berr", "浪漫"),
    "Lazarus, Henry": ("亨利·拉扎勒斯", "Henry Lazarus", "浪漫"),
    "Kling, Henri": ("亨利·克林", "Henri Kling", "浪漫"),
    "Magnani, Aurelio": ("奥雷利奥·马尼亚尼", "Aurelio Magnani", "浪漫"),
    "Périer, Auguste": ("奥古斯特·佩里耶", "Auguste Périer", "20 世纪"),
    "Küffner, Joseph": ("约瑟夫·库夫纳", "Joseph Küffner", "古典"),
    "Joplin, Scott": ("斯科特·乔普林", "Scott Joplin", "20 世纪"),
    "Various": ("多位作曲家", "Various", "未分期"),
    "Anonymous": ("佚名", "Anonymous", "未分期"),
}

COMPOSER_NAMES = json.loads((ROOT / "scripts" / "composer-names.json").read_text(encoding="utf-8"))

TITLE_ALIASES = {
    "Clarinet Concerto in A major, K.622": "A 大调单簧管协奏曲",
    "Clarinet Concerto, K.622": "A 大调单簧管协奏曲",
    "Clarinet Concerto No.1, Op.73": "F 小调第一单簧管协奏曲",
    "Clarinet Concerto No.2, Op.74": "降 E 大调第二单簧管协奏曲",
    "Clarinet Concertino, Op.26": "单簧管小协奏曲",
    "Concertino in E-flat major, Op.26": "降 E 大调单簧管小协奏曲",
    "2 Clarinet (or Viola) Sonatas, Op.120": "两首单簧管（或中提琴）奏鸣曲",
    "Clarinet Sonata No.1, Op.120 No.1": "F 小调第一单簧管奏鸣曲",
    "Clarinet Sonata No.2, Op.120 No.2": "降 E 大调第二单簧管奏鸣曲",
    "Clarinet Quintet, K.581": "A 大调单簧管五重奏",
    "Clarinet Quintet, Op.115": "B 小调单簧管五重奏",
    "Clarinet Trio, K.498": "单簧管、中提琴与钢琴三重奏",
    "Trio for Clarinet, Viola and Piano, K.498": "单簧管、中提琴与钢琴三重奏（滚木球三重奏）",
    "Clarinet Trio, Op.114": "A 小调单簧管三重奏",
    "Grand Duo Concertant, Op.48": "大二重协奏曲",
    "3 Romances, Op.94": "三首浪漫曲",
    "3 Romances, Op. 94": "三首浪漫曲",
    "Première Rapsodie": "第一狂想曲",
    "Petite pièce": "小品",
    "4 Stücke, Op.5": "四首小品",
    "4 Fantasiestücke for Clarinet (Violin) and Piano, Op.43": "四首幻想小品",
    "Märchenerzählungen, Op.132": "童话叙事曲",
    "8 Pieces for Clarinet, Viola and Piano, Op.83": "八首单簧管、中提琴与钢琴小品",
    "Contrasts for Violin, Clarinet and Piano, Sz.111": "对比（小提琴、单簧管与钢琴）",
    "3 Pieces for Clarinet Solo, K033": "三首单簧管独奏小品",
    "40 Studies for Clarinet Solo": "40 首单簧管独奏练习曲",
    "32 Etudes for Clarinet": "32 首单簧管练习曲",
    "26 Etudes for Clarinet Solo": "26 首单簧管独奏练习曲",
    "416 Etüden für Klarinette": "416 首单簧管练习曲",
    "30 Caprices for the Clarinet, Opp.1-5": "30 首单簧管随想曲",
    "21 Capricci per clarinetto": "21 首单簧管随想曲",
    "Grosse theoretisch praktische Klarinett-Schule, Opp.49, 51": "单簧管理论与演奏教程",
    "Vollständige Clarinett Schule, Opp.63-64": "单簧管完整教程",
    "Méthode complète de clarinette": "单簧管完整教程",
    "Clarinet School": "单簧管教程",
    "Clarinet Method": "单簧管教程",
    "Septet, Op.20": "降 E 大调七重奏",
    "Octet, D.803": "F 大调八重奏",
    "Wind Quintet, Op.43": "木管五重奏",
    "Kleine Kammermusik, Op.24 No.2": "小型室内乐",
    "Quintet for Piano and Winds, K.452": "钢琴与木管五重奏",
    "Quintet for Piano and Winds Op.16": "钢琴与木管五重奏",
    "The Entertainer": "演艺人",
    "Clair de Lune": "月光",
    "Suite Bergamasque": "贝加摩组曲",
    "Carmen": "卡门",
    "Der Freischütz, Op.77": "自由射手",
}

TITLE_NAMES = json.loads((ROOT / "scripts" / "title-names.json").read_text(encoding="utf-8"))

NUMBERS = {"1": "一", "2": "二", "3": "三", "4": "四", "5": "五", "6": "六", "7": "七", "8": "八", "9": "九"}
KEYS = {
    "A major": "A 大调", "A minor": "A 小调", "B major": "B 大调", "B minor": "B 小调",
    "B-flat major": "降 B 大调", "B-flat minor": "降 B 小调", "Bb major": "降 B 大调",
    "C major": "C 大调", "C minor": "C 小调", "D major": "D 大调", "D minor": "D 小调",
    "E major": "E 大调", "E minor": "E 小调", "E-flat major": "降 E 大调", "Eb major": "降 E 大调",
    "F major": "F 大调", "F minor": "F 小调", "G major": "G 大调", "G minor": "G 小调",
}


def fetch_json(params: dict[str, str]) -> dict:
    url = API + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": "ClarinetArchive/1.0 (public catalogue metadata only)"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                return json.load(response)
        except Exception as error:
            if attempt == 2:
                raise
            retry_after = getattr(error, "headers", {}).get("Retry-After") if hasattr(error, "headers") else None
            time.sleep(int(retry_after) if retry_after else 3 * (attempt + 1))
    raise RuntimeError("unreachable")


def category_members(category: str) -> list[dict]:
    members = []
    continuation = {}
    while True:
        payload = fetch_json({
            "action": "query", "list": "categorymembers", "cmtitle": category,
            "cmnamespace": "0", "cmlimit": "500", "format": "json", "formatversion": "2", **continuation,
        })
        members.extend(payload.get("query", {}).get("categorymembers", []))
        continuation = payload.get("continue") or payload.get("query-continue", {}).get("categorymembers")
        if not continuation:
            break
        time.sleep(0.5)
    return members


def split_title(page_title: str) -> tuple[str, str]:
    match = re.match(r"^(.*) \(([^()]*)\)$", page_title)
    return (match.group(1), match.group(2)) if match else (page_title, "Unknown")


def natural_name(value: str) -> str:
    if "," not in value:
        return value
    surname, given = value.split(",", 1)
    return f"{given.strip()} {surname.strip()}"


def catalogue_number(work: str) -> str | None:
    match = re.search(r"(Opp?\.\s*\d[\dA-Za-z .\-–/]*|K\.?\s*\d+(?:\s*No\.\d+)?|WoO\s*\d+|D\.\d+|BV\s*\d+|Sz\.\d+|W\.\d+|CCW[\dA-Za-z\-]+|HV\s*\d+)", work)
    return match.group(1).strip(" .") if match else None


def chinese_title(work: str) -> str:
    if work in TITLE_NAMES:
        return TITLE_NAMES[work]
    if work in TITLE_ALIASES:
        return TITLE_ALIASES[work]
    key_match = re.search(r" in ([A-G](?:-flat|b)? (?:major|minor))", work)
    prefix = KEYS[key_match.group(1)] if key_match and key_match.group(1) in KEYS else ""
    patterns = [
        (r"^(\d+) (?:Clarinet )?(?:Etudes|Studies)\b", lambda m: f"{m.group(1)} 首单簧管练习曲"),
        (r"^(\d+) (?:Caprices|Capricci)\b", lambda m: f"{m.group(1)} 首单簧管随想曲"),
        (r"^(\d+) Pieces for Clarinet Solo\b", lambda m: f"{m.group(1)} 首单簧管独奏小品"),
        (r"^(\d+) Pieces for Clarinet\b", lambda m: f"{m.group(1)} 首单簧管小品"),
        (r"Clarinet Concerto No\.?(\d+)", lambda m: f"{prefix}第{NUMBERS.get(m.group(1), m.group(1))}单簧管协奏曲"),
        (r"Clarinet Concertino", lambda m: f"{prefix}单簧管小协奏曲"),
        (r"Clarinet Concerto", lambda m: f"{prefix}单簧管协奏曲"),
        (r"Concerto for 2 Clarinets", lambda m: f"{prefix}双单簧管协奏曲"),
        (r"Sonata for Solo Clarinet", lambda m: f"{prefix}单簧管独奏奏鸣曲"),
        (r"Clarinet Sonata No\.?(\d+)", lambda m: f"{prefix}第{NUMBERS.get(m.group(1), m.group(1))}单簧管奏鸣曲"),
        (r"Clarinet Sonata", lambda m: f"{prefix}单簧管奏鸣曲"),
        (r"Clarinet Quintet", lambda m: f"{prefix}单簧管五重奏"),
        (r"Clarinet Quartet", lambda m: f"{prefix}单簧管四重奏"),
        (r"Clarinet Trio", lambda m: f"{prefix}单簧管三重奏"),
        (r"Wind Quintet|Woodwind Quintet", lambda m: f"{prefix}木管五重奏"),
        (r"Suite for Clarinet Solo", lambda m: "单簧管独奏组曲"),
        (r"Partita for solo Clarinet", lambda m: "单簧管独奏帕蒂塔"),
        (r"Solo for Clarinet", lambda m: "单簧管独奏"),
        (r"Variations.*Clarinet|Variations for Clarinet", lambda m: "单簧管变奏曲"),
        (r"Fantasia.*Clarinet|Fantasy.*Clarinet", lambda m: "单簧管幻想曲"),
        (r"(?:Etudes|Etüden|Studien|Studies|Exercises).*Clarinet|(?:Etudes|Studies) for the Clarinet", lambda m: "单簧管练习曲"),
        (r"Clarinet (?:Method|School|Instructor)|Méthode.*clarinette|Klarinettenschule|Clarinettenschule", lambda m: "单簧管教程"),
    ]
    for pattern, translate in patterns:
        match = re.search(pattern, work, re.IGNORECASE)
        if match:
            return translate(match)
    return work


def genre_for(work: str, instrumentation: str) -> str:
    lower = work.lower()
    if re.search(r"etude|étude|etüden|studies|studi|method|méthode|schule|exercises|exercices|instructor|tutor|technique", lower):
        return "练习曲"
    if "concerto" in lower or "concertino" in lower:
        return "协奏曲"
    if "sonata" in lower or "sonatine" in lower or "sonatina" in lower:
        return "奏鸣曲"
    if "variation" in lower or "variazioni" in lower:
        return "变奏曲"
    if "fantas" in lower or "fantais" in lower:
        return "幻想曲"
    if "quintet" in lower or "quintett" in lower:
        return "五重奏"
    if "trio" in lower:
        return "三重奏"
    if "duo" in lower or "duet" in lower or instrumentation == "室内乐" and "2 clarinets" in lower:
        return "二重奏"
    return "小品" if instrumentation in {"无伴奏独奏", "单簧管与钢琴"} else "其他"


def clarinet_type(work: str) -> str:
    lower = work.lower()
    if "bass clarinet" in lower:
        return "低音单簧管"
    if "basset clarinet" in lower:
        return "巴塞特单簧管"
    if re.search(r"clarinet (?:in|for) a\b", lower):
        return "A 调单簧管"
    if re.search(r"(?:b-flat|bb|b♭)[ -]clarinet|clarinet in (?:b-flat|bb|b♭)", lower):
        return "降 B 调单簧管"
    if re.search(r"(?:e-flat|eb|e♭)[ -]clarinet|clarinet in (?:e-flat|eb|e♭)", lower):
        return "降 E 调单簧管"
    return "未特别注明"


def make_record(page: dict, instrumentation: str, relation: str) -> dict:
    work, composer_key = split_title(page["title"])
    zh, english, period = COMPOSERS.get(composer_key, (natural_name(composer_key), natural_name(composer_key), "未分期"))
    zh = COMPOSER_NAMES.get(english, zh)
    composer = f"{zh} / {english}" if zh != english else english
    actual_instrumentation = "练习曲与教程" if instrumentation == "无伴奏独奏" and genre_for(work, instrumentation) == "练习曲" else instrumentation
    return {
        "id": page["pageid"],
        "title": chinese_title(work),
        "originalTitle": work,
        "composer": composer,
        "catalogue": catalogue_number(work),
        "period": period,
        "genre": genre_for(work, actual_instrumentation),
        "instrumentation": actual_instrumentation,
        "clarinetType": clarinet_type(work),
        "relation": relation,
        "sourceUrl": "https://imslp.org/wiki/" + urllib.parse.quote(page["title"].replace(" ", "_"), safe="()'"),
    }


def main() -> None:
    records = {}
    for category, instrumentation, relation in CATEGORIES:
        members = category_members(category)
        print(f"{category}: {len(members)}")
        for page in members:
            if page["pageid"] not in records:
                records[page["pageid"]] = make_record(page, instrumentation, relation)
        time.sleep(0.5)
    output = sorted(records.values(), key=lambda row: (row["composer"].split(" / ")[0], row["originalTitle"]))
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(output)} unique public catalogue records to {OUTPUT}")


if __name__ == "__main__":
    main()
