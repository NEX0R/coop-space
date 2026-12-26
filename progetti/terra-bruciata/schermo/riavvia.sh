# Esce dal mondo, chiude Minecraft, rimette i pack, riavvia e rientra nel primo mondo della lista.
cd "$(dirname "$0")" || exit 1
S=${TB_FOTO:-$TEMP}
DATI="$(cygpath -u "$APPDATA")/Minecraft Bedrock"
M="$(ls -d "$DATI"/Users/[0-9]*/games/com.mojang/minecraftWorlds/terra_bruciata_prova | head -1)"
[ -n "$M" ] || { echo "mondo terra_bruciata_prova non trovato"; exit 1; }
verde() { python fotomc.py $S/r.png >/dev/null; python -c "
from PIL import Image; im=Image.open(r'$S/r.png').convert('RGB'); W,H=im.size; r,g,b=im.getpixel((int(W*$1),int(H*$2))); print('$3',r,g,b); exit(0 if g>r+40 else 1)"; }
if [ "$1" != "fuori" ]; then
  python mc.py esc >/dev/null; sleep 1.5; python mc.py tasti 28,28,28 >/dev/null; sleep 0.5
  verde 0.29 0.66 salva || exit 1
  python mc.py invio >/dev/null; sleep 12
fi
taskkill //IM Minecraft.Windows.exe >/dev/null 2>&1; sleep 6
cd ../../.. && MONDO_TB="$(cygpath -m "$M")" node progetti/terra-bruciata/schermo/aggiorna-mondo.mjs
cd progetti/terra-bruciata/schermo
cmd //c start "" minecraft: ; sleep 32
python mc.py tasti 26 >/dev/null; sleep 0.7; python mc.py tasti 28 >/dev/null; sleep 0.7
verde 0.5 0.47 gioca || exit 1
python mc.py invio >/dev/null; sleep 4; python mc.py tasti 28,28 >/dev/null; sleep 0.7; python mc.py invio >/dev/null; sleep 40
f=$(ls -t "$DATI/logs/"* | head -1); grep "Plugin Discovered" "$f" | tail -1 | cut -c1-80
