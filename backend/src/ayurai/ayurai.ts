import { BadRequestException, Body, Controller, ForbiddenException, Header, HttpCode, Module, Post, Req } from '@nestjs/common';
import { IsIn, IsString, Length } from 'class-validator';
import { IncomingMessage } from 'node:http';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { classify, education, educationSource, Language, localTopic } from './topics';

class Question {
  @IsString() @Length(1,600) question!:string;
  @IsIn(['hi','en']) language!:Language;
}
type Entry = {source:string; text:string};
@Controller('ayurai')
class Assistant {
  constructor(private readonly auth:AuthService, private readonly db:Database){}
  @Post('ask')
  @HttpCode(200)
  @Header('Cache-Control','private, no-store')
  async ask(@Req() req:IncomingMessage,@Body() input:Question) {
    const user=await this.auth.current(req);
    if(user.role!=='PATIENT')throw new ForbiddenException();
    const question=input.question.trim();
    if(!question)throw new BadRequestException();
    const hi=input.language==='hi';
    const t=(en:string,hindi:string)=>hi?hindi:en;
    if(/(book\b|cancel|reschedule|create|change|set\b|add\b|postpone|बदल|बनाना|बनाओ|बनाएँ|बुक|रद्द|लगाओ)/i.test(question) && /reminder|appointment|अनुस्मारक|अपॉइंटमेंट/i.test(question)){
      const action=/reminder|अनुस्मारक/i.test(question)?'portal-notices':'portal-appointments';
      return {action,message:t('Review the details in your portal and submit the form to confirm a change.','बदलाव की पुष्टि के लिए पोर्टल में विवरण जाँचें और फ़ॉर्म जमा करें।'),entries:[]};
    }
    if(/diagnos|cure|should I|double.*dose|निदान|इलाज|खुराक बढ़ा/i.test(question)){
      return {message:t('Your clinician can assess that question. You can ask me to show your saved care instructions.','इस प्रश्न के लिए अपने चिकित्सक से सलाह लें। आप अपने सहेजे गए देखभाल निर्देश देख सकते हैं।'),entries:[]};
    }
    const direct=classify(question);
    const inferred=direct?undefined:await localTopic(question,process.env.AYURAI_OLLAMA_MODEL);
    const fallback=/tablets|pills|गोली/i.test(question)?'prescriptions':/calendar|bookings|बैठक/i.test(question)?'appointments':/exercise|breathing|व्यायाम|योग/i.test(question)?'activities':undefined;
    const topic=direct??inferred??fallback;
    const unavailable=!direct&&!inferred&&!!process.env.AYURAI_OLLAMA_MODEL;
    if(!topic)return {message:t('Choose a saved-record topic below, or ask about Ayurveda.','नीचे रिकॉर्ड का विषय चुनें या आयुर्वेद के बारे में पूछें।'),entries:[],unavailable};
    if(topic==='overview'||topic==='safety')return {message:education[topic][input.language],reference:educationSource,entries:[]};
    const patientId=user.id;
    const now=new Date();
    const appointment={patientId,status:{in:['CONFIRMED','COMPLETED'] as ('CONFIRMED'|'COMPLETED')[]}};
    const plan={appointment};
    const entries:Entry[]=[];
    const add=(source:string,id:string,text:string)=>entries.push({source:source+' · '+id,text});
    const time=(date:Date)=>date.toLocaleString(hi?'hi-IN':'en-GB',{timeZone:'UTC',timeZoneName:'short'});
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
          heading=t('Upcoming visits','आगामी मुलाकातें');
          const rows=await tx.appointment.findMany({where:{patientId,status:{in:['REQUESTED','CONFIRMED']},startsAt:{gte:now}},orderBy:{startsAt:'asc'},take:10,select:{id:true,status:true,startsAt:true,doctor:{select:{doctorProfile:{select:{displayName:true}}}}}});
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
    return {message:entries.length?heading:heading+' — '+t('No matching saved records.','कोई संबंधित रिकॉर्ड नहीं मिला।'),entries,unavailable};
  }
}
@Module({imports:[AuthModule],controllers:[Assistant]})
export class AyurAiModule {}
