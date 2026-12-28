import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyTraffic,campaignLabel,clickSource,platformLabel,trafficEvidence} from '../src/lib/traffic.ts';
test('链接渠道名称和实际来源证据分开显示',()=>{
  const tagged=classifyTraffic({utmSource:"ChatGPT.com",referrer:"https://www.bing.com/search?q=private"});
  assert.equal(platformLabel(tagged.platform),"ChatGPT");
  assert.equal(trafficEvidence[tagged.evidence],"链接标记");
  assert.equal(tagged.host,"www.bing.com");
  assert.equal(platformLabel("wechat"),"微信");
  assert.equal(platformLabel("copilot.microsoft.com"),"Microsoft Copilot");
  assert.equal(platformLabel("chatgpt.com.example.org"),"chatgpt.com.example.org");
  assert.equal(platformLabel("my-campaign"),"my-campaign");
});
test('来源按域名边界分类，微信环境不冒充推荐来源',()=>{
 assert.equal(classifyTraffic({referrer:'https://google.com.evil.test/a'}).channel,'external');
 assert.equal(classifyTraffic({referrer:'https://gemini.google.com/app'}).platform,'Gemini');
 assert.equal(classifyTraffic({wechat:true}).channel,'unknown');
 assert.equal(classifyTraffic({referrer:'https://musetoken.store/?token=secret'}).host,'');
 assert.equal(classifyTraffic({referrer:'https://chatgpt.com/'}).channel,'ai');
});
test('推广标记优先，来源不保留路径凭据或敏感参数',()=>{
 const r=classifyTraffic({utmSource:'XHS',utmCampaign:'poster_01',referrer:'https://google.com/?q=secret',page:'/admin/private'});
 assert.equal(r.platform,'xhs');assert.equal(r.evidence,'tag');assert.equal(r.host,'google.com');assert.equal(r.page,'/');
 assert.equal(campaignLabel('buyer@example.com'),'');assert.equal(campaignLabel('https://example.com'), '');
 assert.equal(classifyTraffic({referrer:'https://user:pass@example.com/'}).host,'');
 assert.equal(campaignLabel('海报01'),'海报01');
});
test('点击归因只保留渠道，平台标记不记录原始广告标识',()=>{
  for(const [key,platform] of [['gclid','Google Ads'],['msclkid','Bing Ads'],['ttclid','TikTok Ads']]){
    const click=clickSource(new URLSearchParams({[key]:'private-test-click'}));
    const r=classifyTraffic({clickSource:click,page:'/guides/order-help/',referrer:'https://www.example.com/checkout?private=1'});
    assert.equal(r.platform,platform);assert.equal(r.evidence,'click');
    assert.equal(r.page,'/guides/order-help/');
    assert.ok(!JSON.stringify(r).includes('private'));
    assert.equal(classifyTraffic({clickSource:click,utmSource:'campaign1'}).evidence,'tag');
  }
  assert.equal(classifyTraffic({clickSource:'unverified'}).channel,'unknown');
  assert.equal(clickSource(new URLSearchParams('msclkid=&other=anything')),'');
});
test('区分搜索、AI 与站内跳转，不记录回跳地址、联系方式或设备标识',()=>{
  for(const [host,expected] of [['copilot.microsoft.com','Microsoft Copilot'],['www.bing.com','Bing'],['mp.weixin.qq.com','微信公众号'],['tieba.baidu.com','百度贴吧'],['b23.tv','哔哩哔哩'],['kimi.moonshot.cn','Kimi']]) {
    assert.equal(classifyTraffic({referrer:'https://'+host+'/content'}).platform,expected);
  }
  for(const host of ['127.0.0.1','localhost','pre.musetoken.store','private.internal','12345678.example.org']){
    assert.equal(classifyTraffic({referrer:'https://'+host+'/path'}).host,'');
  }
  assert.equal(classifyTraffic({referrer:'https://bing.com.example.org/'}).channel,'external');
  for(const tag of ['token-example','12345678901','a'.repeat(32),'private@invalid.test','direct_12345'])assert.equal(campaignLabel(tag),'');
});
