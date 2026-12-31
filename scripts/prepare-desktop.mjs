import {mkdir, rm, cp, writeFile, readFile} from 'node:fs/promises'
const directory = 'desktop-app'
const root = JSON.parse(await readFile('package.json', 'utf8'))
await rm(directory, {recursive:true, force:true})
await mkdir(directory, {recursive:true})
for (const [source, target] of [['desktop/main.cjs','main.cjs'], ['dist-offline/index.html','index.html'], ['LICENSE','LICENSE'], ['COPYRIGHT','COPYRIGHT'], ['LICENSING.md','LICENSING.md'], ['THIRD_PARTY_NOTICES.md','THIRD_PARTY_NOTICES.md'], ['licenses','licenses']]) {
  await cp(source, `${directory}/${target}`, {recursive:true})
}
await writeFile(`${directory}/package.json`, JSON.stringify({name:'werkbox-planner', version:root.version,
  description:'Independent offline shelf planner for WERKBOX', main:'main.cjs',
  author:'WERKBOX planner contributors', license:'GPL-3.0-only'}, null, 2)+'\n')
console.log('Prepared isolated desktop application; no private projects or root node_modules included.')
