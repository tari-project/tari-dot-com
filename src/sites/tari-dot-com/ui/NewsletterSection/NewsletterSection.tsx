'use client';

import { useId, useState } from 'react';
import { useSubscribeNewsletter } from '@/services/api/useSubscribeNewsletter';
import { useCaptcha } from '@/ui-shared/hooks/useCaptcha';
import {
    Card,
    Description,
    Eyebrow,
    FeedbackMessage,
    FieldWrapper,
    Form,
    FormFields,
    HeaderGroup,
    Heading,
    Input,
    SectionWrapper,
    SubmitButton,
    VisuallyHiddenLabel,
} from './styles';

export interface NewsletterSectionProps {
    variant?: 'default' | 'embedded';
}

export default function NewsletterSection({ variant = 'default' }: NewsletterSectionProps) {
    const idPrefix = useId();
    const nameInputId = `${idPrefix}-newsletter-name`;
    const emailInputId = `${idPrefix}-newsletter-email`;
    const isEmbedded = variant === 'embedded';

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const { mutateAsync: subscribeNewsletter } = useSubscribeNewsletter();
    const { token, markup, reset } = useCaptcha('light');

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!trimmedEmail || !token || isLoading || isSuccess) {
            return;
        }

        setIsLoading(true);
        setErrorMessage(null);

        try {
            const result = await subscribeNewsletter({
                email: trimmedEmail,
                name: trimmedName || undefined,
                token,
            });

            if (result.success) {
                setIsSuccess(true);
            } else {
                reset?.();
                setErrorMessage("We couldn't complete your subscription. Please try again.");
            }
        } catch {
            reset?.();
            setErrorMessage("We couldn't complete your subscription. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <SectionWrapper id="newsletter" $embedded={isEmbedded} aria-label="Newsletter signup">
            <Card $embedded={isEmbedded}>
                <HeaderGroup>
                    <Eyebrow>Newsletter</Eyebrow>
                    <Heading>Stay in the loop</Heading>
                    <Description>
                        Get the latest Tari protocol updates, news, contests, and drops delivered straight to your
                        inbox.
                    </Description>
                </HeaderGroup>

                {!isSuccess ? (
                    <Form onSubmit={handleSubmit}>
                        <FormFields>
                            <FieldWrapper>
                                <VisuallyHiddenLabel htmlFor={nameInputId}>Name</VisuallyHiddenLabel>
                                <Input
                                    id={nameInputId}
                                    type="text"
                                    placeholder="Name"
                                    autoComplete="name"
                                    $embedded={isEmbedded}
                                    value={name}
                                    onChange={(e) => {
                                        setName(e.target.value);
                                        if (errorMessage) setErrorMessage(null);
                                    }}
                                />
                            </FieldWrapper>
                            <FieldWrapper>
                                <VisuallyHiddenLabel htmlFor={emailInputId}>Email</VisuallyHiddenLabel>
                                <Input
                                    id={emailInputId}
                                    type="email"
                                    placeholder="Email"
                                    autoComplete="email"
                                    required
                                    $embedded={isEmbedded}
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        if (errorMessage) setErrorMessage(null);
                                    }}
                                />
                            </FieldWrapper>
                        </FormFields>

                        {markup}

                        {errorMessage && (
                            <FeedbackMessage role="alert" $variant="error">
                                {errorMessage}
                            </FeedbackMessage>
                        )}

                        <SubmitButton type="submit" disabled={isLoading || isSuccess || !token || !trimmedEmail}>
                            <span>
                                {isLoading ? 'Subscribing...' : 'Subscribe'}
                                {!isLoading && (
                                    <svg
                                        width="21"
                                        height="20"
                                        viewBox="0 0 21 20"
                                        fill="none"
                                        aria-hidden="true"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <path
                                            d="M20.5 10C20.5 4.4774 16.0226 0 10.5 0C4.9774 0 0.5 4.4774 0.5 10C0.5 15.5226 4.9774 20 10.5 20C16.0226 20 20.5 15.5226 20.5 10ZM10.2764 14.3923C10.2047 14.3212 10.1477 14.2366 10.1087 14.1434C10.0696 14.0502 10.0493 13.9502 10.0489 13.8492C10.0485 13.7482 10.068 13.6481 10.1063 13.5546C10.1446 13.4611 10.201 13.376 10.2721 13.3043L12.7875 10.7692H6.36538C6.16137 10.7692 5.96572 10.6882 5.82146 10.5439C5.6772 10.3997 5.59615 10.204 5.59615 10C5.59615 9.79599 5.6772 9.60033 5.82146 9.45607C5.96572 9.31181 6.16137 9.23077 6.36538 9.23077H12.7875L10.2721 6.69567C10.201 6.62389 10.1446 6.53879 10.1064 6.44524C10.0681 6.35169 10.0486 6.25152 10.0491 6.15045C10.0495 6.04937 10.0699 5.94938 10.109 5.85617C10.1481 5.76296 10.2051 5.67837 10.2769 5.60721C10.3487 5.53606 10.4338 5.47974 10.5274 5.44147C10.6209 5.40321 10.7211 5.38374 10.8222 5.38419C11.0263 5.38509 11.2217 5.46704 11.3654 5.61202L15.1822 9.45817C15.3252 9.60226 15.4054 9.79702 15.4054 10C15.4054 10.203 15.3252 10.3977 15.1822 10.5418L11.3654 14.388C11.2942 14.4599 11.2096 14.517 11.1163 14.5561C11.023 14.5952 10.923 14.6156 10.8218 14.616C10.7207 14.6164 10.6204 14.5968 10.5269 14.5585C10.4333 14.5201 10.3482 14.4636 10.2764 14.3923Z"
                                            fill="black"
                                        />
                                    </svg>
                                )}
                            </span>
                        </SubmitButton>
                    </Form>
                ) : (
                    <FeedbackMessage role="status" $variant="success">
                        <strong>You’re all set!</strong> We’ll send you the latest Tari news, contests, and drops.
                    </FeedbackMessage>
                )}
            </Card>
        </SectionWrapper>
    );
}
