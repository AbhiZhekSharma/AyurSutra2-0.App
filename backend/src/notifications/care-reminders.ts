import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { IncomingMessage } from 'node:http';
import { AuthService, Database } from '../auth/auth';
import { uuidPattern } from '../request.dto';
import { audit } from '../audit';
import { approved, categories, conditionCare, defaults, wellness } from './care-worker';

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
class Preferences {
  @IsIn(['en','hi']) language!: string;
  @IsString() @Length(1,80) zone!: string;
  @Matches(clock) quietStart!: string;
  @Matches(clock) quietEnd!: string;
  @IsArray() @ArrayMaxSize(categories.length) @ArrayUnique() @IsIn(categories,{each:true}) categories!: string[];
}
class Schedule {
  @IsIn(categories) category!: string;
  @IsOptional() @Matches(uuidPattern) planId?: string;
  @IsOptional() @Matches(uuidPattern) source?: string;
  @IsISO8601({strict:true}) @Matches(/Z$/) at!: string;
  @IsInt() @Min(1) @Max(14) days!: number;
  @IsOptional() @IsString() @Length(1,1000) instructions?: string;
}
class Adjustment {
  @IsIn(['CANCEL','SNOOZE','RESCHEDULE']) action!: 'CANCEL'|'SNOOZE'|'RESCHEDULE';
  @IsOptional() @IsISO8601({strict:true}) @Matches(/Z$/) at?:string;
}
class ReminderInstructions {
  @IsString() @Length(1,1000) instructions!:string;
}

@Controller('notifications/care')
export class CareRemindersController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  @Post('preferences')
  async preferences(@Req() req: IncomingMessage, @Body() prefs: Preferences) {
    const user = await this.auth.current(req);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    try { new Intl.DateTimeFormat('en', { timeZone: prefs.zone }); } catch { throw new BadRequestException(); }
    return this.db.$transaction(async tx => {
      const saved = await tx.carePreferences.upsert({ where: {userId:user.id}, create: {userId:user.id,...prefs}, update: prefs });
      await tx.careReminder.updateMany({where:{userId:user.id,status:'PENDING',category:{notIn:prefs.categories}},data:{status:'CANCELLED'}});
      return saved;
    });
  }
  @Get('health')
  @Header('Cache-Control','no-store')
  async health(@Req() req:IncomingMessage) {
    const user=await this.auth.current(req);
    if(user.role!=='ADMIN') throw new ForbiddenException();
    const counts=await this.db.careReminder.groupBy({by:['status'],_count:{_all:true}});
    const due=await this.db.careReminder.count({where:{status:'PENDING',dueAt:{lte:new Date()}}});
    return {due,counts:Object.fromEntries(counts.map(row=>[row.status,row._count._all]))};
  }
  @Get()
  @Header('Cache-Control','no-store')
  async overview(@Req() req: IncomingMessage,@Query('planId') planId?:string,@Query('view') view?: string) {
    const user = await this.auth.current(req);
    if (user.role === 'ADMIN' || (user.role === 'DOCTOR' && !user.verifiedAt)) throw new ForbiddenException();
    const [savedPreferences, profile] = user.role === 'PATIENT' ? await Promise.all([
      this.db.carePreferences.findUnique({where:{userId:user.id}}),
      this.db.patientProfile.findUnique({where:{userId:user.id},select:{timeZone:true}}),
    ]) : [null, null];
    const preferences = user.role === 'PATIENT' ? savedPreferences ?? { ...defaults, zone: profile?.timeZone ?? defaults.zone } : null;
    const where = user.role === 'PATIENT' ? {userId:user.id} : {planId,plan:{appointment:{doctorId:user.id}}};
    const zone = profile?.timeZone ?? preferences?.zone ?? defaults.zone;
    const today = new Date(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())+'T00:00:00Z');
    const todayActivitiesQuery = user.role === 'PATIENT' ? this.db.dailyActivity.findMany({where:{localDate:today,plan:{appointment:{patientId:user.id,status:{in:['CONFIRMED','COMPLETED']}}}},select:{id:true,title:true,category:true,completedAt:true,skippedAt:true},orderBy:{id:'asc'}}) : [];
    const therapiesQuery = user.role === 'PATIENT' ? this.db.therapySession.findMany({where:{reservation:{patientId:user.id,status:'CONFIRMED',endsAt:{gt:new Date()}}},select:{id:true,therapyName:true,reservation:{select:{startsAt:true}}},orderBy:{reservation:{startsAt:'asc'}},take:10}) : [];
    if (view === 'home') {
      if (user.role !== 'PATIENT') throw new ForbiddenException();
      const [todayActivities, therapies] = await Promise.all([todayActivitiesQuery, therapiesQuery]);
      return { todayActivities, therapies };
    }
    const [upcoming,history,todayActivities,therapies,medications] = await Promise.all([
      this.db.careReminder.findMany({where:{...where,status:'PENDING'},orderBy:{dueAt:'asc'},take:100}),
      this.db.careReminder.findMany({where:{...where,status:{not:'PENDING'}},orderBy:{dueAt:'desc'},take:100}),
      todayActivitiesQuery,
      therapiesQuery,
      user.role === 'PATIENT' ? this.db.notification.findMany({where:{userId:user.id,kind:'MEDICATION_REMINDER',readAt:null,availableAt:{gt:new Date()}},select:{id:true,availableAt:true,prescription:{select:{medication:true}}},orderBy:{availableAt:'asc'},take:10}) : [],
    ]);
    return { preferences, upcoming, history, todayActivities, therapies, medications };
  }
  @Post()
  async schedule(@Req() req: IncomingMessage,@Body() body: Schedule) {
    const actor = await this.auth.current(req);
    const at = new Date(body.at);
    if (+at <= Date.now() || +at > Date.now()+350*86400000) throw new BadRequestException();
    return this.db.$transaction(async tx => {
      let userId = actor.id;
      if (body.planId) {
        if (actor.role !== 'DOCTOR' || !actor.verifiedAt) throw new ForbiddenException();
        const plan = await tx.treatmentPlan.findFirst({where:{id:body.planId,appointment:{doctorId:actor.id}},select:{appointment:{select:{patientId:true}}}});
        if (!plan) throw new NotFoundException();
        userId = plan.appointment.patientId;
      } else if (actor.role !== 'PATIENT' || !wellness.some(kind=>kind===body.category)) throw new ForbiddenException();
      const source = body.source ?? 'self';
      const patientInstructions = body.instructions?.trim() || null;
      if (body.category === conditionCare ? !patientInstructions : body.instructions != null) throw new BadRequestException();
      const data = {userId, planId:body.planId ?? null, category:body.category,source,patientInstructions};
      const prefs = await tx.carePreferences.findUnique({where:{userId}});
      if (!prefs?.categories.includes(body.category)) throw new BadRequestException('Patient opt-in required');
      if (!await approved(tx,data)) throw new BadRequestException('Care source unavailable');
      if (await tx.careReminder.count({where:{userId,status:'PENDING'}})+body.days>200) throw new BadRequestException('Pending reminder limit reached');
      const dates = await tx.$queryRaw<{due:Date}[]>`SELECT CASE WHEN n=0 THEN ${at}::timestamptz ELSE ((${at}::timestamptz AT TIME ZONE ${prefs.zone}) + n * interval '1 day') AT TIME ZONE ${prefs.zone} END AS due FROM generate_series(0,${body.days-1}::int) n`;
      const saved = await tx.careReminder.createMany({data:dates.map(({due})=>({...data,dueAt:due,scheduledAt:due})),skipDuplicates:true});
      if (saved.count && body.category === conditionCare) await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, body.planId);
      return saved;
    },{isolationLevel:'Serializable'});
  }
  @Post(':id/adjust')
  async adjust(@Req() req: IncomingMessage,@Param('id') id:string,@Body() body:Adjustment) {
    const actor = await this.auth.current(req);
    const scope = actor.role === 'PATIENT' ? {userId:actor.id} : actor.role === 'DOCTOR' && actor.verifiedAt ? {plan:{appointment:{doctorId:actor.id}}} : null;
    if (!scope || (actor.role !== 'PATIENT' && body.action === 'SNOOZE')) throw new ForbiddenException();
    return this.db.$transaction(async tx => {
      const job = await tx.careReminder.findFirst({where:{id,...scope,status:'PENDING'}});
      if (!job) throw new NotFoundException();
      const dueAt = body.action === 'RESCHEDULE' ? new Date(body.at??'') : new Date(Math.max(Date.now(),+job.dueAt)+30*60000);
      if (body.action !== 'CANCEL' && (!Number.isFinite(+dueAt) || +dueAt <= Date.now() || +dueAt > Date.now()+365*86400000)) throw new BadRequestException();
      const data = body.action === 'CANCEL' ? {status:'CANCELLED'} : {dueAt};
      return tx.careReminder.update({where:{id},data});
    },{isolationLevel:'Serializable'});
  }
  @Post(':id/instructions')
  async instructions(@Req() req:IncomingMessage,@Param('id') id:string,@Body() body:ReminderInstructions) {
    const actor=await this.auth.current(req);
    if(actor.role!=='DOCTOR'||!actor.verifiedAt) throw new ForbiddenException();
    const instructions=body.instructions.trim();
    if(!instructions) throw new BadRequestException();
    return this.db.$transaction(async tx=>{
      const job=await tx.careReminder.findFirst({where:{id,status:'PENDING',plan:{appointment:{doctorId:actor.id,status:{in:['CONFIRMED','COMPLETED']}}}}});
      if(!job?.planId || !await approved(tx,job)) throw new NotFoundException();
      await tx.careReminder.update({where:{id},data:{patientInstructions:instructions}});
      await audit(tx,'TREATMENT_PLAN_CHANGED',actor.id,job.planId);
      return {id};
    },{isolationLevel:'Serializable'});
  }
}
