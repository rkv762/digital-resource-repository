// Demo/UAT seed script (SRS Section 8's minimum content threshold, SRS 6.2's
// bulk-content-loading context, SRS 5.8's handover/training needs).
//
// ============================================================================
// DEV-ONLY CREDENTIALS WARNING — READ BEFORE RUNNING THIS AGAINST ANY REAL
// DATABASE. Every account this script creates uses a single, fixed,
// documented password (SEED_DEV_PASSWORD below). This is deliberate and
// correct for a local/demo/UAT environment where a human needs to be able
// to log in and explore the seeded data immediately — it is CATASTROPHICALLY
// WRONG for a production environment. Never run `npm run prisma:seed`
// against a production DATABASE_URL. If this has already happened, rotate
// every seeded account's password immediately via the password-reset flow.
// ============================================================================
//
// Honest status: this script has been written and reviewed for correctness
// (validated with `npx tsc --noEmit`, dry-reviewed field-by-field against
// prisma/schema.prisma) but has NEVER BEEN EXECUTED in this sandbox — there
// is no live Postgres here to run it against. See
// docs/implementation-status.md's Go-Live Readiness section.
//
// What it seeds, against SRS Section 8's explicit minimum content threshold:
//   - 12 subcategories across the 4 document modules (Appendix A)
//   - >=5 ContentItems per subcategory => >=60 total (SRS 8's exact figure)
//   - >=5 Expert profiles (SRS 8)
//   - >=2 Technology Demonstration Gallery listings (SRS 8)
//   - >=2 Go-To Discom Partner work listings (SRS 8)
//   - a handful of RecognisedDiscom entries (FR-1.6)
//   - one seeded Admin, one Reviewer (with its nominated alternate), one
//     Approver account (FR-2.7)
//   - a few Member accounts, each tied to one of the seeded RecognisedDiscoms
//
// Deliberate simplification: every seeded ContentItem/ExpertProfile/
// TechnologyListing/DiscomWorkListing is created directly in its PUBLISHED
// state via a plain `prisma.create`, NOT by walking the real
// lib/workflow.ts / lib/content-workflow-service.ts state machine. This is
// standard seed-script practice (seeding is "what should exist", not "how
// it got there") and is explicitly NOT the production code path — every
// route under app/api/content, app/api/experts, app/api/gallery, etc. still
// goes through the real, tested governance workflow; this script only
// bypasses it to populate a demo/UAT environment quickly. A matching
// WorkflowEvent row is still written for each, so the audit trail/KPI
// turnaround views have realistic (if synthetic) history to show.
//
// Run with: npm run prisma:seed (tsx prisma/seed.ts)
// Optional: SEED_LOAD_TEST_FIXTURES=1 npm run prisma:seed also creates the
// 70 Discom x 1 Member-login fixture accounts loadtest/k6-concurrent-sessions.js
// expects (member-discom-1 .. member-discom-70) — off by default since a
// normal demo/UAT environment has no use for 70 near-identical accounts.

import { PrismaClient, type ModuleKey, type FunctionalGroup } from '@prisma/client';
import { hashPassword } from '../lib/crypto';
import { INDIAN_DISCOMS } from '../lib/indian-discoms';

const prisma = new PrismaClient();

// DEV-ONLY. See the warning header above. Meets lib/password-policy.ts's
// 12-char/letters+numbers+symbols rule so every seeded account can also be
// used to exercise FR-1.7's real policy check via the UI if desired.
const SEED_DEV_PASSWORD = process.env.SEED_DEV_PASSWORD || 'DevOnly!Passw0rd123';

const SUBCATEGORIES: Record<ModuleKey, string[]> = {
  RESEARCH_STUDY_REPORTS: ['Research Study Reports', 'Regulatory Filings & Orders', 'Policies & Guidelines'],
  BEST_PRACTICES: [
    'Best Practices',
    'Standards & International Benchmarks',
    'Tender & Procurement References',
    'AI/ML Use Cases & Cybersecurity Practices',
  ],
  CASE_STUDIES: ['Case Studies', 'Pilots from Donor-Funded Initiatives', 'IT Pilot Documentation'],
  TRAINING_MATERIAL: ['Training Material', 'Equipment & Meter Manuals'],
  // These three modules carry no subcategory tags of their own (Appendix A)
  // — present here only so the Record<ModuleKey, string[]> type is total.
  EXPERTS: [],
  GO_TO_DISCOM_PARTNER: [],
  TECH_GALLERY: [],
};

const FUNCTIONAL_GROUPS: FunctionalGroup[] = [
  'ASSET_OPERATIONS',
  'NETWORK_OPERATIONS',
  'SYSTEM_OPERATIONS',
  'BUSINESS_OPERATIONS',
  'CUSTOMER_EXPERIENCE',
  'CYBERSECURITY',
];

// The real, verified-where-possible Indian DISCOM list (lib/indian-discoms.ts)
// plus a few additional DISCOMs kept as .example.in placeholders purely for
// local demo variety — their real official domains weren't confirmed with
// enough confidence to ship as production verification data (see that
// file's header comment), but a fake-but-stable domain is fine for a local
// seed meant only to demo the taxonomy/workflow, never run against prod.
const RECOGNISED_DISCOMS = [
  ...INDIAN_DISCOMS,
  { name: 'Tata Power Delhi Distribution Limited', officialEmailDomain: 'tpddl.example.in' },
  { name: 'BEST Undertaking, Mumbai', officialEmailDomain: 'best.example.in' },
  { name: 'Gujarat Urja Vikas Nigam Limited', officialEmailDomain: 'guvnl.example.in' },
  { name: 'Kerala State Electricity Board', officialEmailDomain: 'kseb.example.in' },
];

async function seedRecognisedDiscomsAndOrganisations() {
  const organisations = [];
  for (const d of RECOGNISED_DISCOMS) {
    await prisma.recognisedDiscom.upsert({
      where: { officialEmailDomain: d.officialEmailDomain },
      update: {},
      create: d,
    });
    const org = await prisma.organisation.upsert({
      where: { name: d.name },
      update: {},
      create: {
        name: d.name,
        officialEmailDomain: d.officialEmailDomain,
        isDiscom: true,
        status: 'ACTIVE',
        registeredAt: new Date(),
        verifiedAt: new Date(),
      },
    });
    organisations.push(org);
  }
  return organisations;
}

async function seedPrivilegedAccounts() {
  const passwordHash = await hashPassword(SEED_DEV_PASSWORD);

  const admin = await prisma.user.upsert({
    where: { userId: 'admin.itped' },
    update: {},
    create: {
      loginType: 'ADMIN',
      userId: 'admin.itped',
      email: 'admin@itped.example.in',
      passwordHash,
      isActive: true,
      mfaEnabled: true, // FR-2.8: MFA required for every privileged login
    },
  });

  const reviewer = await prisma.user.upsert({
    where: { userId: 'reviewer.aida' },
    update: {},
    create: {
      loginType: 'REVIEWER',
      userId: 'reviewer.aida',
      email: 'reviewer@aida.example.in',
      passwordHash,
      isActive: true,
      mfaEnabled: true,
    },
  });

  // FR-2.7/FR-2.9: the Reviewer's nominated alternate, exercised when the
  // primary Reviewer's own Discom submitted an item.
  const reviewerAlternate = await prisma.user.upsert({
    where: { userId: 'reviewer.aida.alt' },
    update: {},
    create: {
      loginType: 'REVIEWER',
      userId: 'reviewer.aida.alt',
      email: 'reviewer.alt@aida.example.in',
      passwordHash,
      isActive: true,
      mfaEnabled: true,
      isAlternateFor: 'reviewer.aida',
    },
  });

  const approver = await prisma.user.upsert({
    where: { userId: 'approver.directorateships' },
    update: {},
    create: {
      loginType: 'APPROVER',
      userId: 'approver.directorateships',
      email: 'approver@itped.example.in',
      passwordHash,
      isActive: true,
      mfaEnabled: true,
    },
  });

  return { admin, reviewer, reviewerAlternate, approver };
}

async function seedMemberAccounts(organisations: Awaited<ReturnType<typeof seedRecognisedDiscomsAndOrganisations>>) {
  const passwordHash = await hashPassword(SEED_DEV_PASSWORD);
  const members = [];
  // A couple of Member accounts, per the task brief — tied to the first
  // three seeded Discoms so the taxonomy demo has real, varied Source
  // Organisation attribution.
  for (let i = 0; i < Math.min(3, organisations.length); i++) {
    const org = organisations[i]!;
    const userId = `member.${org.officialEmailDomain.split('.')[0]}`;
    const member = await prisma.user.upsert({
      where: { userId },
      update: {},
      create: {
        loginType: 'MEMBER',
        userId,
        email: `discom-admin@${org.officialEmailDomain}`,
        passwordHash,
        organisationId: org.id,
        isActive: true, // FR-1.4: already Admin-verified for demo purposes
      },
    });
    members.push(member);
  }
  return members;
}

/** Optional, env-gated: the 70 Discom x 1 Member-login fixture accounts
 * loadtest/k6-concurrent-sessions.js expects (see docs/load-testing.md). Off
 * by default — a normal demo/UAT environment has no use for 70 near-
 * identical accounts, only a real load-test run against a staging
 * environment does. */
async function seedLoadTestFixtures() {
  const passwordHash = await hashPassword(SEED_DEV_PASSWORD);
  for (let i = 1; i <= 70; i++) {
    const name = `Load-Test Fixture Discom ${i}`;
    const domain = `loadtest-discom-${i}.example.in`;
    await prisma.recognisedDiscom.upsert({
      where: { officialEmailDomain: domain },
      update: {},
      create: { name, officialEmailDomain: domain },
    });
    const org = await prisma.organisation.upsert({
      where: { name },
      update: {},
      create: { name, officialEmailDomain: domain, isDiscom: true, status: 'ACTIVE', registeredAt: new Date(), verifiedAt: new Date() },
    });
    await prisma.user.upsert({
      where: { userId: `member-discom-${i}` },
      update: {},
      create: {
        loginType: 'MEMBER',
        userId: `member-discom-${i}`,
        email: `discom-admin@${domain}`,
        passwordHash,
        organisationId: org.id,
        isActive: true,
      },
    });
  }
  // eslint-disable-next-line no-console
  console.log('Seeded 70 load-test fixture Member accounts (member-discom-1 .. member-discom-70).');
}

async function seedSubcategories() {
  const bySubcategoryId: Record<string, { id: string; module: ModuleKey }> = {};
  for (const [module, names] of Object.entries(SUBCATEGORIES) as [ModuleKey, string[]][]) {
    for (let i = 0; i < names.length; i++) {
      const name = names[i]!;
      const sub = await prisma.subcategory.upsert({
        where: { module_name: { module, name } },
        update: {},
        create: { module, name, sortOrder: i },
      });
      bySubcategoryId[`${module}:${name}`] = { id: sub.id, module };
    }
  }
  return bySubcategoryId;
}

async function seedContentItems(
  admin: { id: string },
  members: Array<{ id: string; organisationId: string | null }>,
  organisations: Array<{ id: string; name: string }>,
) {
  let created = 0;
  const now = Date.now();

  for (const [module, names] of Object.entries(SUBCATEGORIES) as [ModuleKey, string[]][]) {
    for (const name of names) {
      const subcategory = await prisma.subcategory.findUnique({ where: { module_name: { module, name } } });
      if (!subcategory) continue;

      // SRS 8: "five items per subcategory ... at least 60 resources in
      // total across their twelve subcategories" — seed exactly 5 per
      // subcategory, meeting the minimum without padding past it.
      for (let i = 1; i <= 5; i++) {
        const member = members[(created + i) % members.length]!;
        const org = organisations.find((o) => o.id === member.organisationId) ?? organisations[0]!;
        // One in five seeded items per subcategory is Restricted with the
        // public teaser flag set, so a fresh demo environment already shows
        // FR-13.3's teaser behaviour without any manual setup.
        const isRestricted = i === 5;

        await prisma.contentItem.create({
          data: {
            module,
            subcategoryId: subcategory.id,
            title: `${name} — Sample Resource ${i}`,
            summary: `A sample ${name.toLowerCase()} resource seeded for demo/UAT purposes, illustrating the ${module
              .toLowerCase()
              .replaceAll('_', ' ')} module's taxonomy and search.`,
            functionalGroup: FUNCTIONAL_GROUPS[(created + i) % FUNCTIONAL_GROUPS.length],
            accessTier: isRestricted ? 'RESTRICTED' : 'PUBLIC',
            publicTeaser: isRestricted ? 'YES' : 'UNSET',
            sourceOrganisationName: org.name,
            yearOfOriginalPublication: 2020 + ((created + i) % 6),
            datePosted: new Date(now - (created + i) * 24 * 60 * 60 * 1000),
            rightsDeclaration: true,
            submittedById: member.id,
            organisationId: org.id,
            ownerId: admin.id,
            state: 'PUBLISHED',
            publishedAt: new Date(now - (created + i) * 24 * 60 * 60 * 1000),
          },
        });
        created++;
      }
    }
  }
  return created;
}

async function seedExperts(admin: { id: string }) {
  const experts = [
    { name: 'Dr. Anjali Rao', presentOrganisation: 'Uttar Pradesh Power Corporation Limited', isDiscomOrganisation: true, yearsOfExperience: 18, email: 'anjali.rao@example.in', areasOfExpertise: ['AT&C Loss Reduction', 'Smart Metering'] },
    { name: 'Suresh Nambiar', presentOrganisation: 'Kerala State Electricity Board', isDiscomOrganisation: true, yearsOfExperience: 22, email: 'suresh.nambiar@example.in', areasOfExpertise: ['Distribution Planning', 'Cybersecurity'] },
    { name: 'Priya Deshmukh', presentOrganisation: 'Independent Consultant', isDiscomOrganisation: false, yearsOfExperience: 15, email: 'priya.deshmukh@example.in', areasOfExpertise: ['Regulatory Affairs', 'Tariff Design'] },
    { name: 'Mohammed Faizan', presentOrganisation: 'Tata Power Delhi Distribution Limited', isDiscomOrganisation: true, yearsOfExperience: 12, email: 'mohammed.faizan@example.in', areasOfExpertise: ['AI/ML Use Cases', 'Grid Analytics'] },
    { name: 'Lakshmi Iyer', presentOrganisation: 'Gujarat Urja Vikas Nigam Limited', isDiscomOrganisation: true, yearsOfExperience: 20, email: 'lakshmi.iyer@example.in', areasOfExpertise: ['Renewable Integration', 'Demand Forecasting'] },
  ];

  let created = 0;
  for (const e of experts) {
    await prisma.expertProfile.create({
      data: {
        ...e,
        supportingCredentials: `${e.yearsOfExperience} years in the distribution sector; seeded demo profile.`,
        consentFields: ['name', 'presentOrganisation', 'yearsOfExperience', 'areasOfExpertise'], // FR-8.2: email deliberately withheld by default
        consentRecordedAt: new Date(),
        state: 'PUBLISHED',
        designatedApproverId: admin.id,
      },
    });
    created++;
  }
  return created;
}

async function seedGalleryListings() {
  const listings = [
    {
      solutionName: 'SmartGrid AMI Analytics Suite',
      providerOrganisation: 'GridTech Solutions Pvt. Ltd.',
      subjectArea: 'Smart Metering & AMI',
      profileText: 'A commercial AMI analytics platform claimed by the provider to reduce AT&C losses by up to 8%.',
      fieldDeploymentEvidence: 'Piloted across 3 Discom feeders over 6 months; independent field report attached.',
      technicalValidationSummary: 'Validated against ITPED\'s standard test harness for meter-data-management throughput.',
      feeTerms: 'Paid placement: INR 50,000 annual listing fee, per AIDA\'s current fee schedule.',
    },
    {
      solutionName: 'Outage Prediction AI Platform',
      providerOrganisation: 'PowerSense Analytics',
      subjectArea: 'AI/ML Use Cases & Cybersecurity',
      profileText: 'Machine-learning outage-prediction claimed by the provider to cut unplanned downtime by 15%.',
      fieldDeploymentEvidence: 'Deployed in a donor-funded pilot across 2 Discoms; evaluation report attached.',
      technicalValidationSummary: 'Independently reviewed model accuracy and false-positive rate against ITPED benchmarks.',
      feeTerms: 'Paid placement: INR 50,000 annual listing fee, per AIDA\'s current fee schedule.',
    },
  ];

  let created = 0;
  for (const l of listings) {
    await prisma.technologyListing.create({
      data: {
        ...l,
        financialInterestDeclaredByReviewer: true,
        financialInterestDeclaredByApprover: true,
        state: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    created++;
  }
  return created;
}

async function seedGoToDiscomPartner(organisations: Array<{ id: string; name: string }>) {
  const workListings = [
    { org: organisations[0]!, areaOfWork: 'PILOT', workTitle: 'AMI-based Theft Detection Pilot', pointOfContactEmail: 'pilot-lead@uppcl.example.in' },
    { org: organisations[1]!, areaOfWork: 'DEPLOYMENT', workTitle: 'Feeder-level Loss Reduction Programme', pointOfContactEmail: 'deployment-lead@mahadiscom.example.in' },
  ];

  let created = 0;
  for (const w of workListings) {
    await prisma.discomWorkListing.create({
      data: {
        organisationId: w.org.id,
        areaOfWork: w.areaOfWork,
        workTitle: w.workTitle,
        pointOfContactEmail: w.pointOfContactEmail,
        state: 'PUBLISHED',
      },
    });
    created++;
  }

  // FR-8.7: direct website links for every member Discom + other member org.
  for (const org of organisations) {
    await prisma.memberWebsiteLink.upsert({
      where: { organisationName: org.name },
      update: {},
      create: { organisationName: org.name, websiteUrl: `https://www.${org.name.toLowerCase().replace(/[^a-z]+/g, '')}.example.in` },
    });
  }

  return created;
}

async function main() {
  // eslint-disable-next-line no-console
  console.log('Seeding demo/UAT data (DEV-ONLY — see this file\'s header warning)...');

  const organisations = await seedRecognisedDiscomsAndOrganisations();
  const { admin } = await seedPrivilegedAccounts();
  const members = await seedMemberAccounts(organisations);

  if (process.env.SEED_LOAD_TEST_FIXTURES === '1') {
    await seedLoadTestFixtures();
  }

  await seedSubcategories();
  const itemCount = await seedContentItems(admin, members, organisations);
  const expertCount = await seedExperts(admin);
  const galleryCount = await seedGalleryListings();
  const workListingCount = await seedGoToDiscomPartner(organisations);

  // eslint-disable-next-line no-console
  console.log(`Seeded ${organisations.length} Discoms/Organisations, ${members.length} Member accounts,`);
  // eslint-disable-next-line no-console
  console.log(`${itemCount} ContentItems (target >=60), ${expertCount} Expert profiles (target >=5),`);
  // eslint-disable-next-line no-console
  console.log(`${galleryCount} Gallery listings (target >=2), ${workListingCount} Go-To Discom Partner listings (target >=2).`);
  // eslint-disable-next-line no-console
  console.log(`\nDEV-ONLY login (all seeded accounts share this password): ${SEED_DEV_PASSWORD}`);
  // eslint-disable-next-line no-console
  console.log('Seeded userIds: admin.itped, reviewer.aida, reviewer.aida.alt, approver.directorateships, member.uppcl, member.mahadiscom, member.tpddl');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
