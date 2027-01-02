"""Read a script, lines.md or trailer.md, and check it. Run directly to see the counts."""
import re
from pathlib import Path

EVENTS = ["gate", "passing", "passed", "trick", "fight", "hit", "crash", "knockout", "win", "loss"]
TRAILER = Path(__file__).parent / "trailer.md"


def read(path=Path(__file__).parent / "lines.md"):
    out, rider, event = [], None, None
    for n, row in enumerate(path.read_text().splitlines(), 1):
        if m := re.fullmatch(r"## (\w+)", row):
            rider = m[1]
        elif m := re.fullmatch(r"### (\w+)", row):
            event = m[1]
            assert event in (["trailer"] if path == TRAILER else EVENTS), f"line {n}: unknown event {event}"
        elif rider and row.startswith("* "):
            m = re.fullmatch(r"\* ([01]\.\d+) ([^:]+): (.+)", row)
            assert m, f"line {n} does not read as effort, acting, words: {row}"
            text = m[3]
            assert not re.search(r"[-\u2013\u2014]", text), f"line {n} has a hyphen or dash"
            act, seconds = m[2], None  # a trailer line also says how long the shot is
            if s := re.fullmatch(r"(.+), (\d\.\d) s", act):
                act, seconds = s[1], float(s[2])
            out.append(dict(rider=rider, event=event, effort=float(m[1]), act=act, seconds=seconds,
                            text=re.sub(r"[{}]", "", text), show=re.sub(r"\{.+?\}", "[BLEEP]", text),
                            bleep=re.findall(r"\{(.+?)\}", text)))
    return out


if __name__ == "__main__":
    lines = read()
    for r in dict.fromkeys(x["rider"] for x in lines):
        mine = [x for x in lines if x["rider"] == r]
        missing = [e for e in EVENTS if sum(x["event"] == e for x in mine) < 2]
        print(f"{r:10}{len(mine):4} lines{'  too few: ' + ', '.join(missing) if missing else ''}")
    print(f"{len(lines)} lines in all, {len({x['text'] for x in lines})} different")
    print(f"{len(read(TRAILER))} trailer lines")
