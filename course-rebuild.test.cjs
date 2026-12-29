const {test}=require('node:test'),assert=require('node:assert/strict'),{buildSync}=require('esbuild');
function load(file){const out=buildSync({entryPoints:[file],bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text,m={exports:{}};new Function('module','exports','require',out)(m,m.exports,require);return m.exports}
const domain=load('frontend/src/domain.ts'),engine=load('frontend/src/lesson-engine.ts'),data=load('frontend/src/data.ts');
test('Every available lesson has taught vocabulary and valid independently finishable checks',()=>{assert.equal(data.lessons.length,340);for(const l of data.lessons){const steps=engine.stepsFor(l.id);assert.ok(steps.length>=6,l.id);assert.equal(steps[0].kind,'words');assert.ok(steps[0].pairs.length);const u={name:'Test'};let count=0;steps.forEach((s,i)=>{if(s.kind==='choice'){assert.ok(s.title,l.id);assert.ok(s.options.length>=2,l.id);assert.ok(Number.isInteger(s.correct)&&s.correct>=0&&s.correct<s.options.length,l.id);domain.answer(u,l.id,String(i),s.correct,true);count++}if(s.kind==='short'||s.kind==='build'){assert.ok(s.answers.length,l.id);domain.answer(u,l.id,String(i),s.answers[0],true);count++}});assert.ok(count>=3,l.id);domain.finish(u,l.id);assert.equal(domain.complete(u,l),true);assert.equal(domain.evidence(u,l).mastered,false)}});
test('Correcting a mistake preserves first-attempt evidence and legacy progress',()=>{const u={name:'Test',courseProgress:{'pt/oi':{done:true}},notes:'keep'};domain.answer(u,'oi','1','bad',false);domain.answer(u,'oi','1','oi',true);assert.equal(u.v2.lessons.oi.answers['1'].firstCorrect,false);assert.equal(u.v2.lessons.oi.answers['1'].attempts,2);assert.equal(u.notes,'keep');assert.equal(domain.complete(u,data.lessons[0]),false)});
test('Draft AI packs are never exposed as ready lessons',()=>{assert.ok(data.packs.every(p=>p.reviewStatus==='draft'));assert.ok(data.lessons.every(l=>!l.pack||l.pack.reviewStatus==='reviewed'));assert.equal(data.units.length,48)});
test('Mastery requires a separate delayed review, never early repetition or simply finishing',()=>{const u={name:'Test'};for(let i=0;i<3;i++)domain.answer(u,'oi',String(i),'oi',true);domain.finish(u,'oi');for(let i=0;i<3;i++)domain.answer(u,'oi',String(i),'oi',true,true);domain.finishReview(u,'oi',false);assert.equal(domain.evidence(u,data.lessons[0]).mastered,false);const r=u.v2.lessons.oi;r.reviewAt=new Date(Date.now()-10000).toISOString();r.reviewStartedAt=new Date().toISOString();domain.finishReview(u,'oi',true);assert.equal(domain.evidence(u,data.lessons[0]).mastered,true);assert.ok(Date.parse(r.reviewAt)>Date.now());assert.equal(Object.keys(r.answers).length,3)});
test('Original 52 lessons retain their stages, followed by 48 modules with six tasks each',()=>{
 const original=data.lessons.slice(0,52);
 assert.deepEqual(original.map(l=>l.id),require('./course-content/lessons.json').map(l=>l.id));
 const stages=['Старт','Первые фразы','Повседневная жизнь','Самостоятельность','Истории и планы','Связная речь'];
 assert.deepEqual(stages.map(level=>original.filter(l=>l.level===level).length),[24,4,6,6,6,6]);
 assert.deepEqual(data.levels,[...stages,'A1','A2','B1','B2','C1','C2']);
 assert.equal(new Set(data.lessons.map(l=>l.id)).size,340);
 for(const u of data.units){
   const rows=data.lessons.filter(l=>l.unitId===u.id);
   assert.deepEqual(rows.map(l=>l.kind),['vocabulary','grammar','listening','reading','writing','review']);
   const c=rows[0].content;
   assert.equal(c.phrases.length,4);
   assert.equal(new Set(c.options).size,3);
   for(const v of [c.model,c.prompt,c.oral,c.text,c.translation,c.rule,c.question,...c.phrases.flat()])assert.ok(v.trim(),u.id);
   for(const l of rows)for(const step of engine.stepsFor(l.id)){
     if(step.kind==='choice') assert.equal(new Set(step.options).size,step.options.length,l.id);
     if(step.kind==='build')assert.equal(step.options.slice().reverse().join(' '),step.answers[0],l.id);
   }
 }
});

test('Module audio survives the build and every dialogue has recordings',()=>{
 const audio=require('./frontend/src/data/audio-index.json');
 for(const lesson of data.lessons.filter(l=>l.kind==='listening')){
  for(const [text] of lesson.content.phrases){
   const src=audio[text.trim().toLocaleLowerCase('pt-BR')];
   assert.ok(src && require('fs').statSync('dist'+src).size>2000,text);
  }
 }
});
test('A learner starting at B1 continues with that module after completing a lesson',()=>{
 const user={name:'Ana'};
 const lesson=data.byId('b1-unit-1-vocabulary');
 domain.finish(user,lesson.id);
 user.v2.current=lesson.id;
 assert.equal(domain.nextLesson(user,data.lessons).id,'b1-unit-1-grammar');
});
