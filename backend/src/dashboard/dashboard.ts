import { Controller, Get, Header, Module, Req } from '@nestjs/common';
import { IncomingMessage } from 'node:http';
import { AuthModule, AuthService, Database } from '../auth/auth';

@Controller('dashboard')
class DashboardController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  @Get('summary')
  @Header('Cache-Control', 'no-store')
  async summary(@Req() request: IncomingMessage) {
    const user = await this.auth.current(request);
    if (user.role === 'ADMIN') {
      const [activeClinics, verifiedDoctors, pendingDoctors, therapyTypes, activePatients, requestedVisits, upcomingVisits] = await this.db.$transaction([
        this.db.clinic.count(),
        this.db.user.count({ where: { role: 'DOCTOR', active: true, verifiedAt: { not: null } } }),
        this.db.user.count({ where: { role: 'DOCTOR', active: true, verifiedAt: null } }),
        this.db.therapyType.count(),
        this.db.user.count({ where: { role: 'PATIENT', active: true } }),
        this.db.appointment.count({ where: { status: 'REQUESTED', therapySession: null } }),
        this.db.appointment.count({ where: { status: 'CONFIRMED', startsAt: { gte: new Date() }, therapySession: null } }),
      ]);
      return { role: 'ADMIN', activeClinics, verifiedDoctors, pendingDoctors, therapyTypes, activePatients, requestedVisits, upcomingVisits };
    }
    if (user.role === 'DOCTOR' && !user.verifiedAt) return { role: 'DOCTOR', verificationPending: true };

    const scope = user.role === 'PATIENT' ? { patientId: user.id } : { doctorId: user.id };
    const now = new Date();
    const visits = { ...scope, therapySession: null };
    const [requested, confirmed, completed, cancelled, upcomingSessions, milestoneCount, completedMilestones] = await this.db.$transaction([
      this.db.appointment.count({ where: { ...visits, status: 'REQUESTED' } }),
      this.db.appointment.count({ where: { ...visits, status: 'CONFIRMED' } }),
      this.db.appointment.count({ where: { ...visits, status: 'COMPLETED' } }),
      this.db.appointment.count({ where: { ...visits, status: 'CANCELLED' } }),
      this.db.therapySession.count({ where: { reservation: { ...scope, startsAt: { gte: now }, status: 'CONFIRMED' } } }),
      this.db.treatmentMilestone.count({ where: { plan: { appointment: scope } } }),
      this.db.treatmentMilestone.count({ where: { completedAt: { not: null }, plan: { appointment: scope } } }),
    ]);
    const appointments = { REQUESTED: requested, CONFIRMED: confirmed, COMPLETED: completed, CANCELLED: cancelled };
    return { role: user.role, verificationPending: false, appointments, upcomingSessions, milestoneCount, completedMilestones };
  }
}

@Module({ imports: [AuthModule], controllers: [DashboardController] })
export class DashboardModule {}
