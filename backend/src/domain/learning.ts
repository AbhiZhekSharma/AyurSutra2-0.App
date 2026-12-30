import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header,
  NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Req,
} from '@nestjs/common';
import { LearningArticle, LearningCategory, Prisma } from '@prisma/client';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsEnum, IsIn, IsInt,
  IsOptional, IsString, IsUrl, isUUID, Matches, MaxLength, Min,
} from 'class-validator';
import { IncomingMessage } from 'node:http';
import { audit } from '../audit';
import { AuthService, Database } from '../auth/auth';

class DraftDto {
  @IsEnum(LearningCategory)
  category!: LearningCategory;

  @IsString() @Matches(/\S/) @MaxLength(140)
  titleEn!: string;
  @IsString() @Matches(/\S/) @MaxLength(140)
  titleHi!: string;
  @IsString() @Matches(/\S/) @MaxLength(400)
  summaryEn!: string;
  @IsString() @Matches(/\S/) @MaxLength(400)
  summaryHi!: string;
  @IsString() @Matches(/\S/) @MaxLength(12000)
  traditionEn!: string;
  @IsString() @Matches(/\S/) @MaxLength(12000)
  traditionHi!: string;
  @IsString() @Matches(/\S/) @MaxLength(12000)
  evidenceEn!: string;
  @IsString() @Matches(/\S/) @MaxLength(12000)
  evidenceHi!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ArrayUnique()
  @MaxLength(500, { each: true })
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true }, { each: true })
  sources!: string[];
}

class RevisionDto {
  @IsInt() @Min(1)
  version!: number;
}

class EditDraftDto extends DraftDto {
  @IsInt() @Min(1)
  version!: number;
}

class ListDto {
  @IsOptional() @IsEnum(LearningCategory)
  category?: LearningCategory;
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;
  @IsOptional() @IsIn(['saved'])
  view?: 'saved';
  @IsOptional() @Matches(/^[1-9]\d{0,4}$/)
  page?: string;
}

class BookmarkDto {
  @IsBoolean()
  bookmarked!: boolean;
}

class ReadingDto {
  @IsIn([50, 100])
  progress!: 50 | 100;
}

const stateSelect = { bookmarked: true, progress: true } as const;
const initialState = { bookmarked: false, progress: 0 };
const pageSize = 24;
const idPipe = new ParseUUIDPipe({ version: '4' });
const uncached = () => Header('Cache-Control', 'private, no-store');

function presentation(article: LearningArticle) {
  const minutes = (content: string) => Math.max(1, Math.ceil(content.trim().split(/\s+/u).length / 180));
  return {
    id: article.id, category: article.category, titleEn: article.titleEn, titleHi: article.titleHi,
    summaryEn: article.summaryEn, summaryHi: article.summaryHi, approvedAt: article.approvedAt,
    minutesEn: minutes(article.traditionEn + ' ' + article.evidenceEn),
    minutesHi: minutes(article.traditionHi + ' ' + article.evidenceHi),
  };
}

@Controller('learning')
export class LearningController {
  private readonly reviewers: Set<string>;

  constructor(private readonly auth: AuthService, private readonly db: Database) {
    const reviewers = (process.env.AYURGYAN_REVIEWER_IDS ?? '').split(',').map(id => id.trim().toLowerCase()).filter(Boolean);
    if (reviewers.some(id => !isUUID(id, '4'))) throw new Error('Invalid AYURGYAN_REVIEWER_IDS');
    this.reviewers = new Set(reviewers);
  }

  private async patient(request: IncomingMessage) {
    const user = await this.auth.current(request);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    return user;
  }

  private async editor(request: IncomingMessage) {
    const user = await this.auth.current(request);
    return {
      id: user.id, draft: user.role === 'ADMIN',
      review: user.role === 'DOCTOR' && Boolean(user.verifiedAt) && this.reviewers.has(user.id),
    };
  }

  @Get('capabilities') @uncached()
  async capabilities(@Req() request: IncomingMessage) {
    const { draft, review } = await this.editor(request);
    return { draft, review };
  }

  @Get('articles') @uncached()
  async list(@Req() request: IncomingMessage, @Query() query: ListDto) {
    const { id: patientId } = await this.patient(request);
    const contains = query.q?.trim();
    const search = { contains, mode: 'insensitive' } as const;
    const page = Number(query.page ?? '1');
    const articles = await this.db.learningArticle.findMany({
      where: {
        approvedAt: { not: null }, category: query.category,
        ...(query.view === 'saved' && { states: { some: { patientId, bookmarked: true } } }),
        ...(contains && { OR: [
          { titleEn: search }, { titleHi: search }, { summaryEn: search }, { summaryHi: search },
          { traditionEn: search }, { traditionHi: search }, { evidenceEn: search }, { evidenceHi: search },
        ] }),
      },
      include: { states: { where: { patientId }, select: stateSelect } },
      orderBy: [{ approvedAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize, take: pageSize + 1,
    });
    return {
      page, hasMore: articles.length > pageSize,
      articles: articles.slice(0, pageSize).map(article => ({
        ...presentation(article), ...article.states[0] ?? initialState,
      })),
    };
  }

  @Get('articles/:id') @uncached()
  async article(@Req() request: IncomingMessage, @Param('id', idPipe) id: string) {
    const { id: patientId } = await this.patient(request);
    const article = await this.db.learningArticle.findFirst({
      where: { id, approvedAt: { not: null } },
      include: { states: { where: { patientId }, select: stateSelect } },
    });
    if (!article) throw new NotFoundException();
    const { traditionEn, traditionHi, evidenceEn, evidenceHi, sources } = article;
    return { ...presentation(article), traditionEn, traditionHi, evidenceEn, evidenceHi, sources, ...article.states[0] ?? initialState };
  }

  @Put('articles/:id/bookmark') @uncached()
  async bookmark(@Req() request: IncomingMessage, @Param('id', idPipe) articleId: string, @Body() body: BookmarkDto) {
    const { id: patientId } = await this.patient(request);
    await this.requirePublished(articleId);
    return this.db.learningState.upsert({
      where: { patientId_articleId: { patientId, articleId } },
      create: { patientId, articleId, bookmarked: body.bookmarked },
      update: { bookmarked: body.bookmarked }, select: stateSelect,
    });
  }

  @Put('articles/:id/progress') @uncached()
  async progress(@Req() request: IncomingMessage, @Param('id', idPipe) articleId: string, @Body() body: ReadingDto) {
    const { id: patientId } = await this.patient(request);
    await this.requirePublished(articleId);
    return this.db.$transaction(async tx => {
      await tx.learningState.createMany({ data: [{ patientId, articleId, progress: body.progress }], skipDuplicates: true });
      await tx.learningState.updateMany({
        where: { patientId, articleId, progress: { lt: body.progress } }, data: { progress: body.progress },
      });
      return tx.learningState.findUniqueOrThrow({ where: { patientId_articleId: { patientId, articleId } }, select: stateSelect });
    });
  }

  private async requirePublished(id: string) {
    if (!(await this.db.learningArticle.findFirst({ where: { id, approvedAt: { not: null } }, select: { id: true } }))) {
      throw new NotFoundException();
    }
  }

  @Get('editor') @uncached()
  async editorialList(@Req() request: IncomingMessage, @Query('page') page = '1') {
    const { draft, review } = await this.editor(request);
    if (!draft && !review) throw new ForbiddenException();
    if (!/^[1-9]\d{0,4}$/.test(page)) throw new BadRequestException();
    const articles = await this.db.learningArticle.findMany({
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: (Number(page) - 1) * pageSize, take: pageSize + 1,
    });
    return { articles: articles.slice(0, pageSize), hasMore: articles.length > pageSize };
  }

  @Post('editor') @uncached()
  async create(@Req() request: IncomingMessage, @Body() body: DraftDto) {
    const actor = await this.editor(request);
    if (!actor.draft) throw new ForbiddenException();
    return this.db.$transaction(async tx => {
      const article = await tx.learningArticle.create({ data: body });
      await audit(tx, 'LEARNING_DRAFT_SAVED', actor.id, article.id);
      return article;
    });
  }

  @Put('editor/:id') @uncached()
  async edit(@Req() request: IncomingMessage, @Param('id', idPipe) id: string, @Body() body: EditDraftDto) {
    const actor = await this.editor(request);
    if (!actor.draft) throw new ForbiddenException();
    const { version, ...draft } = body;
    return this.db.$transaction(async tx => {
      const updated = await tx.learningArticle.updateMany({
        where: { id, version, approvedAt: null }, data: { ...draft, version: { increment: 1 } },
      });
      if (!updated.count) throw new ConflictException('Draft changed or is already published');
      await audit(tx, 'LEARNING_DRAFT_SAVED', actor.id, id);
      return tx.learningArticle.findUniqueOrThrow({ where: { id } });
    });
  }

  @Post('editor/:id/approve') @uncached()
  approve(@Req() request: IncomingMessage, @Param('id', idPipe) id: string, @Body() body: RevisionDto) {
    return this.setPublication(request, id, body.version, true);
  }

  @Post('editor/:id/withdraw') @uncached()
  withdraw(@Req() request: IncomingMessage, @Param('id', idPipe) id: string, @Body() body: RevisionDto) {
    return this.setPublication(request, id, body.version, false);
  }

  private async setPublication(request: IncomingMessage, id: string, version: number, publish: boolean) {
    const actor = await this.editor(request);
    if (!actor.review) throw new ForbiddenException();
    return this.db.$transaction(async tx => {
      const changed = await tx.learningArticle.updateMany({
        where: { id, version, approvedAt: publish ? null : { not: null } },
        data: { approvedAt: publish ? new Date() : null, version: { increment: 1 } },
      });
      if (!changed.count) throw new ConflictException('Article changed. Reload before reviewing.');
      await audit(tx, publish ? 'LEARNING_ARTICLE_APPROVED' : 'LEARNING_ARTICLE_WITHDRAWN', actor.id, id);
      return tx.learningArticle.findUniqueOrThrow({ where: { id } });
    });
  }
}
