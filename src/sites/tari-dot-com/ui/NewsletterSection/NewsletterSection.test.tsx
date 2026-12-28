import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NewsletterSection from './NewsletterSection';

const mockMutateAsync = vi.fn();
const mockResetCaptcha = vi.fn();
let mockCaptchaToken = '';

vi.mock('@/services/api/useSubscribeNewsletter', () => ({
    useSubscribeNewsletter: () => ({
        mutateAsync: (...args: unknown[]) => mockMutateAsync(...args),
    }),
}));

vi.mock('@/ui-shared/hooks/useCaptcha', () => ({
    useCaptcha: () => ({
        token: mockCaptchaToken,
        markup: <div data-testid="turnstile-widget" />,
        reset: mockResetCaptcha,
    }),
}));

describe('NewsletterSection', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockCaptchaToken = '';
    });

    it('keeps submit disabled until both email and Turnstile captcha token are present', () => {
        const { rerender } = render(<NewsletterSection />);

        expect(screen.getByRole('heading', { name: 'Stay in the loop' })).toBeTruthy();
        expect(screen.getByTestId('turnstile-widget')).toBeTruthy();

        const submitButton = screen.getByRole('button', { name: /Subscribe/i });
        expect(submitButton.hasAttribute('disabled')).toBe(true);

        fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@tari.com' } });
        expect(submitButton.hasAttribute('disabled')).toBe(true);

        mockCaptchaToken = 'cf-turnstile-token-123';
        rerender(<NewsletterSection />);
        expect(screen.getByRole('button', { name: /Subscribe/i }).hasAttribute('disabled')).toBe(false);
    });

    it('submits trimmed email and optional name, then renders the confirmation message on success', async () => {
        mockCaptchaToken = 'cf-turnstile-token-456';
        mockMutateAsync.mockResolvedValueOnce({ success: true });

        render(<NewsletterSection variant="embedded" />);

        fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Alice  ' } });
        fireEvent.change(screen.getByLabelText('Email'), { target: { value: '  alice@tari.com  ' } });
        fireEvent.click(screen.getByRole('button', { name: /Subscribe/i }));

        await waitFor(() => {
            expect(mockMutateAsync).toHaveBeenCalledWith({
                email: 'alice@tari.com',
                name: 'Alice',
                token: 'cf-turnstile-token-456',
            });
        });

        expect(screen.getByRole('status').textContent).toContain('You’re all set!');
        expect(mockResetCaptcha).not.toHaveBeenCalled();
    });

    it('omits empty optional name, resets captcha, and surfaces retry feedback on failure', async () => {
        mockCaptchaToken = 'cf-turnstile-token-789';
        mockMutateAsync.mockResolvedValueOnce({ success: false });

        render(<NewsletterSection />);

        const emailInput = screen.getByLabelText('Email');
        fireEvent.change(emailInput, { target: { value: 'bob@tari.com' } });
        fireEvent.click(screen.getByRole('button', { name: /Subscribe/i }));

        await waitFor(() => {
            expect(mockMutateAsync).toHaveBeenCalledWith({
                email: 'bob@tari.com',
                name: undefined,
                token: 'cf-turnstile-token-789',
            });
        });

        expect(mockResetCaptcha).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('alert').textContent).toContain("We couldn't complete your subscription.");

        fireEvent.change(emailInput, { target: { value: 'bob2@tari.com' } });
        expect(screen.queryByRole('alert')).toBeNull();

        mockMutateAsync.mockRejectedValueOnce(new Error('Network failure'));
        fireEvent.click(screen.getByRole('button', { name: /Subscribe/i }));

        await waitFor(() => {
            expect(screen.getByRole('alert').textContent).toContain("We couldn't complete your subscription.");
        });
        expect(mockResetCaptcha).toHaveBeenCalledTimes(2);
    });
});
