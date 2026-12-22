import re,glob
s=''.join(open(f).read() for f in glob.glob('game/js/*.js') if 'three' not in f)
open('bake/kr.txt','w').write(''.join(sorted(set(re.findall('[가-힣]',s)))))
