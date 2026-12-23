'use client';

import styled, { css } from 'styled-components';

export const SectionWrapper = styled.section<{ $embedded?: boolean }>`
    width: 100%;
    position: relative;
    z-index: 1;

    ${({ $embedded }) =>
        $embedded
            ? css`
                  padding: 64px 0 0 0;
              `
            : css`
                  padding: 20px 80px 150px 80px;

                  @media (max-width: 1400px) {
                      padding: 20px 60px 150px 60px;
                  }

                  @media (max-width: 1107px) {
                      padding: 20px 40px 60px 40px;
                  }

                  @media (max-width: 666px) {
                      padding: 20px 20px 40px 20px;
                  }
              `}
`;

export const Card = styled.div<{ $embedded?: boolean }>`
    width: 100%;
    max-width: ${({ $embedded }) => ($embedded ? '1151px' : '1604px')};
    margin: 0 auto;
    padding: ${({ $embedded }) => ($embedded ? '64px 48px' : '84px 60px')};
    border-radius: 31px;
    background: ${({ $embedded }) => ($embedded ? '#ffffff' : '#dfe5f2')};
    color: #111;
    border: ${({ $embedded }) => ($embedded ? '1px solid rgba(0, 0, 0, 0.08)' : 'none')};

    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 28px;

    @media (max-width: 1000px) {
        padding: 56px 36px;
    }

    @media (max-width: 666px) {
        padding: 40px 20px;
        border-radius: 24px;
        gap: 22px;
    }
`;

export const HeaderGroup = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    max-width: 680px;
    text-align: center;
`;

export const Eyebrow = styled.span`
    color: #111;
    font-family: var(--font-poppins), sans-serif;
    font-size: 14px;
    font-weight: 700;
    line-height: 130%;
    letter-spacing: 0.08em;
    text-transform: uppercase;
`;

export const Heading = styled.h2`
    color: #111;
    font-family: var(--font-druk), sans-serif;
    font-size: 72px;
    font-style: normal;
    font-weight: 800;
    line-height: 94.2%;
    text-transform: uppercase;
    margin: 0;

    @media (max-width: 1000px) {
        font-size: 58px;
    }

    @media (max-width: 666px) {
        font-size: 44px;
    }
`;

export const Description = styled.p`
    color: #111;
    font-family: var(--font-poppins), sans-serif;
    font-size: 18px;
    font-style: normal;
    font-weight: 500;
    line-height: 135%;
    opacity: 0.75;
    margin: 0;

    @media (max-width: 666px) {
        font-size: 15px;
    }
`;

export const Form = styled.form`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 15px;
    width: 100%;
    max-width: 680px;
`;

export const FormFields = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;

    @media (max-width: 768px) {
        flex-direction: column;
    }
`;

export const FieldWrapper = styled.div`
    width: 100%;
`;

export const VisuallyHiddenLabel = styled.label`
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
`;

export const Input = styled.input<{ $embedded?: boolean }>`
    width: 100%;
    height: 60px;
    padding: 20px 32px;
    color: #000;
    background: ${({ $embedded }) => ($embedded ? '#f3f2f8' : '#ffffff')};
    font-family: var(--font-poppins), sans-serif;
    font-size: 16px;
    font-style: normal;
    font-weight: 500;
    line-height: 100%;
    border-radius: 100px;
    border: 1px solid rgba(0, 0, 0, 0.08);

    &::placeholder {
        color: #000;
        opacity: 0.5;
    }

    &:focus {
        outline: 2px solid #000;
        outline-offset: 1px;
    }
`;

export const SubmitButton = styled.button`
    width: 100%;
    height: 60px;
    padding: 10px 20px;

    display: flex;
    justify-content: center;
    align-items: center;

    border-radius: 100px;
    border: none;
    background: #ffbe40;
    cursor: pointer;

    color: #000;
    font-family: var(--font-poppins), sans-serif;
    font-size: 15px;
    font-style: normal;
    font-weight: 700;
    line-height: 94.2%;
    letter-spacing: -0.5px;

    span {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        transition: transform 0.3s ease-in-out;
    }

    &:hover:not(:disabled) {
        span {
            transform: scale(1.05);
        }
    }

    &:active:not(:disabled) {
        span {
            transform: scale(1);
        }
    }

    &:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }
`;

export const FeedbackMessage = styled.div<{ $variant: 'success' | 'error' }>`
    width: 100%;
    max-width: 680px;
    padding: 16px 24px;
    border-radius: 16px;
    text-align: center;
    font-family: var(--font-poppins), sans-serif;
    font-size: 16px;
    font-weight: 500;
    line-height: 140%;

    ${({ $variant }) =>
        $variant === 'success'
            ? css`
                  background: rgba(255, 255, 255, 0.75);
                  color: #111;
              `
            : css`
                  background: rgba(185, 28, 28, 0.1);
                  color: #991b1b;
              `}
`;
