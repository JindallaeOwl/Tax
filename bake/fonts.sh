cd "$(dirname "$0")/.."
R='U+20-7E,U+B0,U+B7,U+D7,U+2014,U+2190-2193,U+25A0-25CF'
K=$(cat bake/kr.txt)
pyftsubset node_modules/galmuri/dist/Galmuri11.ttf --unicodes="$R" --text="$K" --flavor=woff2 --output-file=game/fonts/crt.woff2
pyftsubset node_modules/@fontsource/b612/files/b612-latin-400-normal.woff2 --unicodes="$R" --flavor=woff2 --output-file=game/fonts/panel.woff2
ls -la game/fonts
