import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { describe, expect, it } from 'vitest';
import { postToLd } from './metadata';
import { Lesson } from '@/services/lib/lessons';
import { Update } from '@/services/lib/updates';

describe('metadata and frontmatter', () => {
    it('includes datePublished and description in JSON-LD for updates and lessons', () => {
        const update: Update = {
            slug: '2024-01-10-update-125',
            title: 'A new bug bounty program!',
            date: '2024-01-10T00:00:00.000Z',
            excerpt: 'Tari expands its responsible disclosure bug bounty program.',
            content: 'Body',
            thumbnail: '/assets/updates/img/hacker_bg.webp',
            og_image: '',
            tag: 'Developer Update',
            author: 'CjS77',
        };
        const lesson: Lesson = {
            slug: '01_keys',
            title: 'Introduction to Keys',
            date: '2020-04-11T12:00:00.000Z',
            excerpt: 'Learn how to generate Ristretto secret and public keys in Rust using the tari_crypto crate.',
            content: 'Body',
            order: 0,
            author: 'Cayle Sharrock',
        };

        const updateLd = postToLd(update);
        const lessonLd = postToLd(lesson);

        expect(updateLd).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: 'A new bug bounty program!',
            datePublished: '2024-01-10T00:00:00.000Z',
            description: 'Tari expands its responsible disclosure bug bounty program.',
        });
        expect(lessonLd).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: 'Introduction to Keys',
            datePublished: '2020-04-11T12:00:00.000Z',
            description: 'Learn how to generate Ristretto secret and public keys in Rust using the tari_crypto crate.',
        });
    });

    it('omits datePublished and description when absent on a lesson', () => {
        const lessonWithoutOptionalFields: Lesson = {
            slug: '00_intro',
            title: 'Intro',
            content: 'Body',
            order: 0,
        };

        const ld = postToLd(lessonWithoutOptionalFields);
        expect('datePublished' in ld).toBe(false);
        expect('description' in ld).toBe(false);
    });

    it('ensures every lesson and update markdown file has excerpt and valid date frontmatter', () => {
        for (const dir of ['_lessons', '_updates']) {
            const fullDir = path.join(process.cwd(), dir);
            const files = fs.readdirSync(fullDir).filter((file) => file.endsWith('.md'));
            expect(files.length).toBeGreaterThan(0);

            for (const file of files) {
                const raw = fs.readFileSync(path.join(fullDir, file), 'utf8');
                const { data } = matter(raw);
                expect(typeof data.excerpt, `${dir}/${file} missing string excerpt`).toBe('string');
                expect(data.excerpt.trim().length, `${dir}/${file} has empty excerpt`).toBeGreaterThan(20);
                expect(data.date, `${dir}/${file} missing date`).toBeDefined();
                const parsedDate = typeof data.date === 'string' ? new Date(data.date) : data.date;
                expect(
                    parsedDate instanceof Date && !Number.isNaN(parsedDate.getTime()),
                    `${dir}/${file} has invalid date`,
                ).toBe(true);
            }
        }
    });
});
