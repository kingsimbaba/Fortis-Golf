import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('666 anchor labels update to the first player name without changing selected partners',()=>{
 const elements={p0:{value:'Nick'},p1:{value:'Andy'},p2:{value:'Davie'},p3:{value:'Ralf'},highLowPairingMethod:{value:'666'},highLowPartnerFirst:{value:'3'},highLowPartnerSecond:{value:'1'},highLowPartnerFirstLabel:{},highLowPartnerSecondLabel:{},highLowPairingPreview:{}};
 const document={getElementById:id=>elements[id]||null,querySelectorAll:()=>[]};
 const window={FortisGameModes:{choices:()=>['highLow']},FortisHighLow:{isMode:m=>m==='highLow',fixedPartners:(a,b)=>[a,b,[1,2,3].find(i=>i!==a&&i!==b)]}};
 vm.runInNewContext(readFileSync(new URL('../scripts/high-low-ui.js',import.meta.url),'utf8'),{window,document});
 window.FortisHighLowUI.pairingSetup();assert.equal(elements.highLowPartnerFirstLabel.textContent,'前六洞：Nick 的搭檔');assert.equal(elements.highLowPartnerSecondLabel.textContent,'中六洞：Nick 的搭檔');assert.equal(elements.highLowPartnerFirst.value,'3');assert.equal(elements.highLowPartnerSecond.value,'1');
 elements.p0.value='<New Name>';window.FortisHighLowUI.pairingSetup();assert.equal(elements.highLowPartnerFirstLabel.textContent,'前六洞：<New Name> 的搭檔');assert.ok(elements.highLowPairingPreview.textContent.includes('<New Name> + Ralf'));
 elements.p0.value='';window.FortisHighLowUI.pairingSetup();assert.equal(elements.highLowPartnerFirstLabel.textContent,'前六洞：第一位球員 的搭檔');
});
