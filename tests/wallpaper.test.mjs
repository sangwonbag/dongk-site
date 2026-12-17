import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateWallpaper } from '../src/data/wallpaper.js'
import { GUIDE_ARTICLES } from '../src/data/guideData.js'
const run = opts => calculateWallpaper({mode:'area',area:15,height:2.3,width:1.06,length:15.6,trim:10,repeat:0,spare:0,...opts})
for (const [width,length,strips,per,rolls] of [[1.06,15.6,28,6,5],[0.93,17.75,32,7,5],[0.53,12.5,56,5,12]]) {
  for (const trim of [0,10]) test(width+'m / '+trim+'cm',()=>{
    const r=run({width,length,trim})
    assert.deepEqual([r.strips,r.yieldPerRoll,r.rolls],[strips,per,rolls])
  })
}
test('wall rounding',()=>assert.deepEqual(run({mode:'walls',walls:[3.3,3.3,2.12]}).counts,[4,4,2]))
test('repeat',()=>assert.equal(run({repeat:53}).rolls,6))
test('spare',()=>assert.equal(run({spare:10}).rolls,6))
test('invalid',()=>{for(const opts of [{width:0},{length:2},{trim:''},{repeat:-1},{area:''},{mode:'walls',walls:[]},{height:0},{spare:101}]) assert.throws(()=>run(opts))})
test('guide registration',()=>assert.equal(GUIDE_ARTICLES['wallpaper-quantity'].relatedCategory,'벽지'))
