from pathlib import Path
import base64, json, re, zipfile

ROOT=Path(__file__).parent
config=json.loads((ROOT/'assets/data/camp-vfx.json').read_text())
(ROOT/'ambience-config.js').write_text('window.AMBIENCE_CONFIG = '+json.dumps(config,ensure_ascii=False)+';\n')
def data(path):
    return 'data:image/webp;base64,'+base64.b64encode((ROOT/path).read_bytes()).decode()
catalog=json.loads((ROOT/'catalog.js').read_text().split('=',1)[1].strip().rstrip(';'))
for c in catalog:c['asset']=data(c['asset'])
css=(ROOT/'style.css').read_text().replace('assets/forest.webp',data('assets/forest.webp')).replace('assets/ui-icons.webp',data('assets/ui-icons.webp'))
js=(ROOT/'game.js').read_text()
for name in ['hero','forest','dungeon-room','ui-icons','campfire','outpost','lair']:
    js=js.replace("'assets/"+name+".webp'",json.dumps(data('assets/'+name+'.webp')))
js=re.sub(r"'assets/building-'\s*\+\s*id\s*\+\s*'\.webp'",'window.EMBEDDED_BUILDINGS[id]',js)
buildings={n:data('assets/building-'+n+'.webp') for n in ['kitchen','forge','guard','hall','store','lodge']}
html=(ROOT/'index.html').read_text()
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
inline='window.CHARACTERS='+json.dumps(catalog,ensure_ascii=False)+';window.EMBEDDED_BUILDINGS='+json.dumps(buildings)+';\n'+(ROOT/'ambience-config.js').read_text()+'\n'+(ROOT/'world-map.js').read_text()+'\n'+(ROOT/'camp-vfx.js').read_text()+'\n'+(ROOT/'dungeon.js').read_text()+'\n'+js
inline=inline.replace('</script','<\\/script')
html=re.sub(r'<script src="(?:catalog|ambience-config|world-map|camp-vfx|dungeon|game)\.js"></script>', '', html)
html=html.replace('</body>','<script>'+inline+'</script></body>')
(ROOT/'la-phong-offline.html').write_text(html)
files=['index.html','style.css','game.js','camp-vfx.js','world-map.js','dungeon.js','ambience-config.js','catalog.js','server.cjs','package.json','README.md','build_offline.py','restyle_dst.py','test-demo.cjs','test-camp-vfx.cjs','test-home-control.cjs','test-world-map.cjs','test-village.cjs','test-dungeon.cjs','test-battle-hud.cjs','test-ui.cjs','test-clean-ui.cjs','test-illustrated-icons.cjs','test-survival-expansion.cjs','la-phong-offline.html']
with zipfile.ZipFile(ROOT/'la-phong-demo.zip','w',zipfile.ZIP_DEFLATED) as z:
    for file in files:
        z.write(ROOT/file,'la-phong-demo/'+file)
    for folder in ['assets','.agents/skills','design','production/qa']:
        for path in (ROOT/folder).rglob('*'):
            if path.is_file():z.write(path,'la-phong-demo/'+str(path.relative_to(ROOT)))
    for name in ['AGENTS.md','skill-routes.md','skills-import.json','project.yaml']:
        z.write(ROOT/name,'la-phong-demo/'+name)
print('Offline HTML:',round((ROOT/'la-phong-offline.html').stat().st_size/1024/1024,2),'MiB')
print('Project ZIP:',round((ROOT/'la-phong-demo.zip').stat().st_size/1024/1024,2),'MiB')
