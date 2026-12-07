export type Language = 'en' | 'hi';
export const topics = ['prescriptions','schedules','stages','instructions','appointments','activities','overview','safety'] as const;
export type Topic = typeof topics[number];
export const education = {
  overview: {
    en: 'Ayurveda is a traditional Indian system of care that includes diet, movement, lifestyle and medicinal preparations. Evidence varies by practice and condition.',
    hi: 'आयुर्वेद भारत की एक पारंपरिक चिकित्सा पद्धति है जिसमें आहार, गतिविधि, जीवनशैली और औषधियाँ शामिल हैं। प्रमाण अभ्यास और स्वास्थ्य स्थिति के अनुसार अलग होते हैं।',
    hinglish: 'Ayurveda Bharat ki ek paramparik care system hai. Ismein aahar, physical activity, lifestyle aur aushadhiyaan shamil hain. Evidence har practice aur health condition ke liye alag hai.',
  },
  safety: {
    en: 'Some Ayurvedic preparations contain metals that can be harmful. Discuss the exact product with your clinician before using it alongside prescribed medicines.',
    hi: 'कुछ आयुर्वेदिक औषधियों में हानिकारक धातुएँ हो सकती हैं। निर्धारित दवाओं के साथ किसी उत्पाद का उपयोग करने से पहले अपने चिकित्सक से उस उत्पाद पर चर्चा करें।',
    hinglish: 'Kuch Ayurvedic preparations mein harmful metals ho sakte hain. Prescribed medicines ke saath koi product lene se pehle uska naam apne clinician ko batayein.',
  },
};
export const educationSource = 'https://www.nccih.nih.gov/health/ayurvedic-medicine-in-depth';
export function classify(question:string): Topic | undefined {
  const rules: [Topic, RegExp][] = [
    ['safety', /herbal safety|supplement|heavy metal|जड़ी|सुरक्षा/i],
    ['schedules', /reminder|medication schedule|medicine time|when.*(take|medicine|medication)|दवा.*(समय|कब)|अनुस्मारक/i],
    ['prescriptions', /prescri|medicine|medication|dose|dawai|dava|दवा|पर्च/i],
    ['appointments', /appointment|consultation|visit|mulakat|अपॉइंटमेंट|अपॉइंटमेन्ट|मुलाकात|परामर्श/i],
    ['activities', /activit|routine|tasks|गतिविधि|कार्य|दिनचर्या/i],
    ['instructions', /instruction|restriction|preparation|recovery|निर्देश|तैयारी|पाबंदी/i],
    ['stages', /phase|stage|milestone|panchakarma|चरण|पंचकर्म/i],
    ['overview', /ayurved|आयुर्वेद/i],
  ];
  return rules.find(([,pattern])=>pattern.test(question))?.[0];
}

// Only public vocabulary can leave the API process. No record, identifier or raw prompt is forwarded.
const vocabulary = ['tablets','pills','calendar','bookings','exercise','breathing','diet','wellness','supplements','ritual','routine','गोली','व्यायाम','योग','आहार','समय','दिन','बैठक'];
let pending = 0;
export async function localTopic(question:string, model:string|undefined, send:typeof fetch=fetch):Promise<Topic|undefined> {
  if (!model || !/^[a-zA-Z0-9._:-]{1,80}$/.test(model) || /cloud/i.test(model) || pending >= 2) return;
  const words = question.toLowerCase().split(/[^\p{L}\p{M}]+/u);
  const hints = vocabulary.filter(word=>words.includes(word));
  if (!hints.length) return;
  pending++;
  try {
    const res=await send('http://127.0.0.1:11434/api/chat',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(2500),headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model,stream:false,options:{temperature:0,num_predict:20},messages:[
        {role:'system',content:'Return exactly one topic from '+topics.join(', ')+' or unknown.'},
        {role:'user',content:hints.join(' ')},
      ]}),
    });
    if(!res.ok)return;
    const result=await res.json();
    return topics.find(topic=>topic===result.message?.content?.trim());
  } catch {return;} finally {pending--;}
}
