import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
english_invite = Path(sys.argv[2])
assets = Path(__file__).parent
changes = {}

for relative, persian in [('default3.handlebars', False), ('translations/default3_fa.handlebars', True)]:
    path = root / 'views' / relative
    text = path.read_text(encoding='utf-8')
    text, links = re.subn(r'^.*<span id="accountCustomIconsSpan".*\n', '', text, flags=re.M)
    text, toggles = re.subn(r"^.*QV\('accountCustomIconsSpan', true\);.*\n", '', text, flags=re.M)
    assert (links, toggles) == (1, 1)
    zone = 'تهران' if persian else 'Tehran'
    label = 'منطقهٔ زمانی' if persian else 'Time zone'
    text, count = re.subn(
        r"var n = getstore\('loctag', 0\), y = '';\n[\s\S]*?x \+= '</select>';",
        "var y = '';\n            var x = '<select id=d2locselect class=\"form-select\" disabled>"
        f'<option value="Asia/Tehran">{zone} (Asia/Tehran)</option></select>\';',
        text,
    )
    assert count == 1
    text, count = re.subn(r'addHtmlFormFloating\("[^"\n]+", x\)(?=;\n\n            if \(\(userinfo.siteadmin)', f'addHtmlFormFloating("{label}", x)', text)
    assert count == 1
    text, count = re.subn(
        r"\n            var n = getstore\('loctag', 0\);\n            var m = Q\('d2locselect'\).value;\n[\s\S]*?\n            }",
        '',
        text,
    )
    assert count == 1
    anchor = "+ 'agentinvite?c=' + message.cookie +"
    assert text.count(anchor) == 2
    text = text.replace(anchor, anchor + (" '&lang=fa' +" if persian else " '&lang=en' +"))
    changes[path] = text

for relative, lang in [('agentinvite.handlebars', 'en'), ('translations/agentinvite_fa.handlebars', 'fa')]:
    path = root / 'views' / relative
    text = (path if path.exists() else english_invite).read_text(encoding='utf-8')
    text, count = re.subn(r'<html\b[^>]*>', f'<html lang="{lang}" dir="{"rtl" if lang == "fa" else "ltr"}">', text, count=1)
    assert count == 1
    text = text.replace('</head>', '<link rel="stylesheet" href="styles/mesh-agent-invite.css">\n    </head>', 1)
    text = text.replace('<body id="body"', '<body class="mesh-agent-invite" id="body"', 1)
    assert 'class="mesh-agent-invite"' in text
    changes[path] = text
    if lang == 'fa':
        changes[path.with_name('agentinvite-min_fa.handlebars')] = text

css = root / 'public/styles'
changes[css / 'mesh-agent-invite.css'] = (assets / 'mesh-agent-invite.css').read_text(encoding='utf-8')
workspace = css / 'mesh-workspace.css'
changes[workspace] = workspace.read_text(encoding='utf-8') + '\n' + (assets / 'mesh-group-rtl.css').read_text(encoding='utf-8')

for path, text in changes.items():
    path.write_text(text, encoding='utf-8')
