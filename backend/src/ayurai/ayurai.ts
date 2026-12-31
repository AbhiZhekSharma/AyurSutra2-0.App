import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, Post, Req } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length, isUUID } from 'class-validator';
import { IncomingMessage } from 'node:http';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { classify, education, educationSource, localTopic, topics, type Topic } from './topics';
import { chatLanguage, followUp, inferConversation, languages, smallTalk, type ChatLanguage } from './conversation';
import { OpenAiConversation, syntheticPatient } from './openai';

class Question {
  @IsString() @Length(1,600) question!:string;
  @IsIn(languages) language!:ChatLanguage;
  @IsOptional() @IsIn(topics) previousTopic?:Topic;
}
type Entry = {source:string; text:string};
@Controller('ayurai')
class Assistant {
  constructor(private readonly auth:AuthService, private readonly db:Database, private readonly hostedChat:OpenAiConversation){}

  private accessFor(user: { role: string; id: string; email: string }) {
    const recordOnly = process.env.AYURAI_MODE === 'staging-demo' || process.env.NODE_ENV === 'production';
    const enrolled = (process.env.AYURAI_SYNTHETIC_PATIENT_IDS ?? '').split(',')
      .map(id => id.trim().toLowerCase()).filter(id => isUUID(id, '4'));
    const allowed = user.role === 'PATIENT' && (!recordOnly ||
      (process.env.AYURAI_MODE === 'staging-demo' && syntheticPatient(user) && enrolled.includes(user.id)));
    return { allowed, recordOnly };
  }

  @Get('access')
  @Header('Cache-Control','private, no-store')
  async access(@Req() req: IncomingMessage) {
    const user = await this.auth.current(req);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    return this.accessFor(user);
  }

  @Post('ask')
  @HttpCode(200)
  @Header('Cache-Control','private, no-store')
  async ask(@Req() req:IncomingMessage,@Body() input:Question) {
    const user=await this.auth.current(req);
    const { allowed, recordOnly } = this.accessFor(user);
    if (!allowed) throw new ForbiddenException();
    const question=input.question.trim();
    if(!question)throw new BadRequestException();
    let language=chatLanguage(question,input.language);
    const t=(en:string,hindi:string,hinglish=en)=>language==='hi'?hindi:language==='hinglish'?hinglish:en;
    if (/\b(?:medical emergency|need an ambulance|can(?:not|'t|’t) breathe|not breathing|severe bleeding)\b|साँस नहीं आ रही|सांस नहीं आ रही|बहुत खून बह रहा|एम्बुलेंस चाहिए|आपातकालीन मदद चाहिए|\bsaans nahi aa rahi\b/i.test(question)) {
      return { emergency: true, entries: [], message: t(
        'If this is happening now, call your local emergency number immediately. In India, call 112. Do not wait for a chat reply.',
        'अगर यह अभी हो रहा है, तो तुरंत अपने स्थानीय आपातकालीन नंबर पर कॉल करें। भारत में 112 पर कॉल करें। चैट के जवाब की प्रतीक्षा न करें।',
        'Agar yeh abhi ho raha hai, turant apne local emergency number par call karein. India mein 112 par call karein. Chat ke jawab ka intezar na karein.',
      ) };
    }
    const direct=classify(question);
    const context=direct??input.previousTopic;
    if(/(book\b|cancel|reschedule|create|change|set\b|add\b|postpone|badal|बदल|बनाना|बनाओ|बनाएँ|बुक|रद्द|लगाओ)/i.test(question) &&
        (context==='schedules'||context==='appointments'||/reminder|appointment|अनुस्मारक|अपॉइंटमेंट/i.test(question))){
      const action=context==='schedules'||/reminder|अनुस्मारक/i.test(question)?'portal-notices':'portal-appointments';
      return {action,message:t('Review the details in your portal and submit the form to confirm a change.','बदलाव की पुष्टि के लिए पोर्टल में विवरण जाँचें और फ़ॉर्म जमा करें।'),entries:[]};
    }
    const clinical = () => {
      return {message:t('Your clinician can assess that question. You can ask me to show your saved care instructions.','इस प्रश्न के लिए अपने चिकित्सक से सलाह लें। आप अपने सहेजे गए देखभाल निर्देश देख सकते हैं।'),entries:[]};
    };
    if(/diagnos|cure|should I|double.*dose|kya.*(lena|leni|ilaaj)|निदान|इलाज|खुराक बढ़ा/i.test(question))return clinical();
    const hosted = recordOnly ? { status: 'skipped' as const } : await this.hostedChat.respond(user, question, language, input.previousTopic);
    const reply = (message: string) => {
      const followUps = {
        concise: '',
        invite_follow_up: t('What would you like to explore next?', 'आप आगे क्या जानना चाहेंगे?', 'Aap aage kya jaanana chahenge?'),
        offer_education: t('Would you like to explore Ayurveda basics or product safety?', 'क्या आप आयुर्वेद की मूल बातें या उत्पाद सुरक्षा समझना चाहेंगे?', 'Aap Ayurveda ki buniyadi jaankari ya product safety ke baare mein jaanana chahenge?'),
        offer_portal_help: t('Would you like help finding an appointment or your care instructions?', 'क्या आपको अपना अपॉइंटमेंट या देखभाल निर्देश खोजने में मदद चाहिए?', 'Kya aapko apna appointment ya care instructions dhoondhne mein madad chahiye?'),
      };
      const followUp = hosted.status === 'ready' ? followUps[hosted.reply] : '';
      return { message: followUp ? message + ' ' + followUp : message, entries: [],
        hosted: hosted.status === 'ready', unavailable: hosted.status === 'unavailable', recordOnly };
    };
    const greeting = smallTalk(question);
    const follow = followUp(question,input.previousTopic);
    const model = recordOnly || direct || greeting || follow ? undefined : await inferConversation(question,language,input.previousTopic);
    if (model?.status === 'ready') language=model.language;
    const intent=greeting??(model?.status==='ready'?model.intent:undefined);
    if(intent==='hello'){
      const profile=syntheticPatient(user) ? await this.db.patientProfile.findUnique({where:{userId:user.id},select:{displayName:true}}) : null;
      const name=profile?.displayName ? ', '+profile.displayName : '';
      return reply(t('Hello'+name+'! How can I help with your care today?','नमस्ते'+name+'! आज मैं आपकी देखभाल में कैसे मदद करूँ?','Namaste'+name+'! Aaj main aapki care mein kaise madad karun?'));
    }
    if(intent==='how')return reply(t('I’m here and ready to help. What’s on your mind?','मैं आपकी मदद के लिए यहाँ हूँ। आप क्या जानना चाहते हैं?','Main yahan hoon. Aap kya jaanana chahte hain?'));
    if(intent==='thanks')return reply(t('You’re welcome! Ask me anytime about your saved care.','आपका स्वागत है! अपनी दर्ज देखभाल के बारे में कभी भी पूछें।','Koi baat nahi! Apni saved care ke baare mein kabhi bhi poochhein.'));
    if(intent==='clinical')return clinical();
    const routed=topics.find(topic=>topic===intent);
    const inferred=recordOnly||direct||follow||routed?undefined:await localTopic(question,process.env.AYURAI_OLLAMA_MODEL);
    const fallback=/tablets|pills|गोली/i.test(question)?'prescriptions':/calendar|bookings|बैठक/i.test(question)?'appointments':/exercise|breathing|व्यायाम|योग/i.test(question)?'activities':undefined;
    const topic=direct??follow??routed??inferred??fallback;
    const unavailable=!recordOnly&&(model?.status==='unavailable'||(!direct&&!follow&&!inferred&&!!process.env.AYURAI_OLLAMA_MODEL));
    if(!topic)return {message:t('I’m not sure what you mean. Try asking about appointments, prescriptions or your care plan.','मैं प्रश्न समझ नहीं पाया। अपॉइंटमेंट, पर्चे या देखभाल योजना के बारे में पूछें।','Mujhe sawaal samajh nahi aaya. Appointments, prescriptions ya apne care plan ke baare mein poochhein.'),entries:[],unavailable,recordOnly:recordOnly||model?.status==='disabled'};
    if (topic === 'overview' || topic === 'safety') {
      if (recordOnly) return reply(t('This demo only shows saved appointments and care records.', 'यह डेमो केवल सहेजे गए अपॉइंटमेंट और देखभाल रिकॉर्ड दिखाता है।'));
      return {...reply(education[topic][language]),reference:educationSource,topic};
    }
    const patientId=user.id;
    const now=new Date();
    const appointment={patientId,status:{in:['CONFIRMED','COMPLETED'] as ('CONFIRMED'|'COMPLETED')[]}};
    const plan={appointment};
    const entries:Entry[]=[];
    const add=(source:string,id:string,text:string)=>entries.push({source:source+' · '+id,text});
    const time=(date:Date)=>date.toLocaleString(language==='hi'?'hi-IN':'en-GB',{timeZone:'UTC',timeZoneName:'short'});
    let heading='';
    await this.db.$transaction(async tx=>{
      const planIds=new Set<string>();
      switch(topic){
        case 'prescriptions': {
          const active=/active|current|सक्रिय|वर्तमान/i.test(question);
          heading=active?t('Prescriptions within their recorded course dates','दर्ज अवधि के अनुसार सक्रिय पर्चे'):t('Recorded prescriptions','दर्ज पर्चे');
          const rows=await tx.prescription.findMany({where:{plan,...(active?{courseStart:{lte:now},courseEnd:{gt:now}}:{})},orderBy:{createdAt:'desc'},take:10,select:{id:true,planId:true,medication:true,dose:true,instructions:true,courseStart:true,courseEnd:true}});
          for(const row of rows){planIds.add(row.planId);add(t('Prescription','पर्चा'),row.id,[row.medication,row.dose,row.instructions,row.courseStart && row.courseEnd ? time(row.courseStart)+' – '+time(row.courseEnd) : t('Course dates unrecorded','अवधि दर्ज नहीं है')].join(' · '));}
          break;
        }
        case 'schedules': {
          heading=t('Upcoming medication reminders. These times are reminder settings.','आगामी दवा अनुस्मारक। ये अनुस्मारक के लिए निर्धारित समय हैं।');
          const legacy=await tx.notification.findMany({where:{userId:patientId,kind:'MEDICATION_REMINDER',availableAt:{gte:now},readAt:null,prescription:{plan}},select:{id:true,availableAt:true,prescription:{select:{medication:true,planId:true}}},orderBy:{availableAt:'asc'},take:10});
          const jobs=await tx.careReminder.findMany({where:{userId:patientId,plan,category:'MEDICATION',status:'PENDING',dueAt:{gte:now}},select:{id:true,source:true,dueAt:true},orderBy:{dueAt:'asc'},take:10});
          const meds=await tx.prescription.findMany({where:{id:{in:jobs.map(j=>j.source)},plan},select:{id:true,medication:true,planId:true}});
          const items=legacy.flatMap(j=>j.prescription?[{id:j.id,at:j.availableAt,rx:j.prescription}]:[]);
          for(const j of jobs){const rx=meds.find(m=>m.id===j.source);if(rx)items.push({id:j.id,at:j.dueAt,rx});}
          for(const item of items.sort((a,b)=>+a.at-+b.at).slice(0,10)){planIds.add(item.rx.planId);add(t('Reminder','अनुस्मारक'),item.id,time(item.at)+' · '+item.rx.medication);}
          break;
        }
        case 'appointments': {
          heading=t('Upcoming visits','आगामी मुलाकातें','Aapki agli appointments');
          const rows=await tx.appointment.findMany({where:{patientId,therapySession:null,status:{in:['REQUESTED','CONFIRMED']},startsAt:{gte:now}},orderBy:{startsAt:'asc'},take:10,select:{id:true,status:true,startsAt:true,doctor:{select:{doctorProfile:{select:{displayName:true}}}}}});
          for(const r of rows)add(t('Appointment','अपॉइंटमेंट'),r.id,[time(r.startsAt),r.doctor.doctorProfile?.displayName,r.status==='CONFIRMED'?t('Confirmed','पुष्ट'):t('Requested','अनुरोधित')].filter(Boolean).join(' · '));
          break;
        }
        case 'activities': {
          heading=t('Assigned activities','निर्धारित गतिविधियाँ');
          const rows=await tx.dailyActivity.findMany({where:{plan,completedAt:null,skippedAt:null},select:{id:true,title:true,localDate:true,planId:true},orderBy:{localDate:'asc'},take:10});
          for(const r of rows){planIds.add(r.planId);add(t('Activity','गतिविधि'),r.id,r.localDate.toISOString().slice(0,10)+' · '+r.title);}
          break;
        }
        case 'stages':
        case 'instructions': {
          heading=topic==='stages'?t('Recorded treatment stages','दर्ज उपचार चरण'):t('Doctor-approved instructions','चिकित्सक के निर्देश');
          const rows=await tx.treatmentPlan.findMany({where:plan,orderBy:{createdAt:'desc'},take:10,select:{id:true,title:true,preparationInstructions:true,therapyInstructions:true,recoveryInstructions:true,restrictions:true,...(topic==='stages'?{milestones:{take:12,orderBy:{createdAt:'asc' as const},select:{id:true,title:true,phase:true,completedAt:true}},sessions:{take:12,where:{reservation:{status:{in:['CONFIRMED' as const,'COMPLETED' as const]}}},orderBy:{reservation:{startsAt:'asc' as const}},select:{id:true,phase:true,therapyName:true}}}:{})}});
          const phase=(key:string)=>({PURVAKARMA:t('Purvakarma','पूर्वकर्म'),PRADHANAKARMA:t('Pradhanakarma','प्रधानकर्म'),PASCHATKARMA:t('Paschatkarma','पश्चात्कर्म')})[key];
          for(const r of rows){
            planIds.add(r.id);
            if(topic==='stages'){
              for(const m of r.milestones)add(t('Milestone','पड़ाव'),m.id,[phase(m.phase),m.title,m.completedAt?t('Completed','पूर्ण'):t('Pending','लंबित')].join(' · '));
              for(const s of r.sessions)add(t('Therapy session','चिकित्सा सत्र'),s.id,[phase(s.phase),s.therapyName].join(' · '));
            }else{
              for(const [label,value] of [[phase('PURVAKARMA'),r.preparationInstructions],[phase('PRADHANAKARMA'),r.therapyInstructions],[phase('PASCHATKARMA'),r.recoveryInstructions],[t('Restrictions','प्रतिबंध'),r.restrictions]])if(value)add(t('Plan','योजना'),r.id,[r.title,label,value].join(' · '));
            }
          }
          break;
        }
      }
      if(planIds.size)await tx.auditLog.createMany({data:[...planIds].map(subjectId=>({action:'TREATMENT_PLAN_ACCESSED',actorId:patientId,subjectId}))});
    });
    return {message:entries.length?heading:heading+' — '+t('No matching saved records.','कोई संबंधित रिकॉर्ड नहीं मिला।','Koi matching record nahi mila.'),entries,unavailable,topic,recordOnly};
  }
}
@Module({imports:[AuthModule],controllers:[Assistant],providers:[OpenAiConversation]})
export class AyurAiModule {}
