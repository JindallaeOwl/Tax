import base64,json
b=open('bake/sculpt.bin','rb').read()
open('game/tex/sculpt.json','w').write(json.dumps({"format":"int16 mesh pack, see js/sculpt.js","data":base64.b64encode(b).decode()}))
