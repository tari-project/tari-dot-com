import {
    ethers,
    Signer as EthersSigner,
    TransactionRequest as EthersTransactionRequest,
    TransactionResponse as EthersTransactionResponse,
    TransactionReceipt as EthersTransactionReceipt,
} from 'ethers';

export enum TransactionState {
    Failed = 'Failed',
    New = 'New',
    Rejected = 'Rejected',
    Sending = 'Sending',
    Sent = 'Sent',
    Timeout = 'Timeout',
}

function getErrorCode(err: unknown): string | number | undefined {
    if (typeof err !== 'object' || err === null) {
        return undefined;
    }
    const record = err as Record<string, unknown>;
    if (typeof record.code === 'string' || typeof record.code === 'number') {
        return record.code;
    }
    const info = record.info;
    if (typeof info === 'object' && info !== null) {
        const innerErr = (info as Record<string, unknown>).error;
        if (typeof innerErr === 'object' && innerErr !== null) {
            const innerCode = (innerErr as Record<string, unknown>).code;
            if (typeof innerCode === 'string' || typeof innerCode === 'number') {
                return innerCode;
            }
        }
    }
    return undefined;
}

export async function sendTransactionWithWagmiSigner(
    signer: EthersSigner,
    transactionRequest: EthersTransactionRequest,
): Promise<{
    state: TransactionState;
    response?: EthersTransactionResponse;
    receipt?: EthersTransactionReceipt;
    actualFeeWei?: bigint;
}> {
    if (!signer.provider) {
        console.error('Signer does not have a provider.');
        return { state: TransactionState.Failed };
    }

    const requestToSend: EthersTransactionRequest = { ...transactionRequest };

    if (requestToSend.value !== undefined && requestToSend.value !== null) {
        try {
            const normalizedValue = ethers.toBigInt(requestToSend.value.toString());
            if (normalizedValue < 0n) {
                console.error('Negative transaction value:', requestToSend.value);
                return { state: TransactionState.Failed };
            }
            requestToSend.value = normalizedValue;
        } catch (e) {
            console.error('Invalid transaction value:', requestToSend.value, e);
            return { state: TransactionState.Failed };
        }
    }

    try {
        console.info('Sending transaction with ether');
        console.info('Transaction request:', requestToSend);
        const txRes = await signer.sendTransaction(requestToSend);
        console.info('Transaction sent with ether, awaiting confirmation');

        // Wait for 2 confirmations with a 5-minute timeout
        const receipt = await signer.provider.waitForTransaction(txRes.hash, 2, 60000 * 5); // 5 minutes
        console.info('Transaction receipt received');

        if (receipt) {
            const effectiveGasPrice = receipt.gasPrice;
            let actualFeeWei: bigint | undefined;
            if (
                receipt.gasUsed !== null &&
                receipt.gasUsed !== undefined &&
                effectiveGasPrice !== null &&
                effectiveGasPrice !== undefined
            ) {
                actualFeeWei = receipt.gasUsed * effectiveGasPrice;
                console.info(`Actual Fee Paid: ${actualFeeWei.toString()} Wei`);
            }

            if (receipt.status === 1) {
                console.info('Transaction succeeded on-chain.');
                // Return the calculated fee along with other data
                return { state: TransactionState.Sent, response: txRes, receipt, actualFeeWei };
            } else {
                console.error('Transaction failed on-chain (status 0).', receipt);
                return { state: TransactionState.Failed, response: txRes, receipt, actualFeeWei };
            }
        } else {
            // This case will now be caught by the timeout error
            console.error('Transaction receipt was null after waiting.');
            return { state: TransactionState.Failed, response: txRes };
        }
    } catch (e: unknown) {
        const code = getErrorCode(e);
        if (code === 'TIMEOUT') {
            console.error('Transaction timed out.', e);
            return { state: TransactionState.Timeout };
        }
        if (code === 'ACTION_REJECTED' || code === 4001) {
            console.info('Transaction rejected by user.');
            return { state: TransactionState.Rejected };
        }
        console.error(`Transaction submission or mining error:`, e);
        return { state: TransactionState.Failed };
    }
}
