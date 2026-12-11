import {
    Question,
    Title,
    Answer,
    Holder,
    Wrapper,
    Header,
    Image,
    ImageCredit,
} from '@/sites/tari-dot-com/pages/BridgesPage/styles';
import BridgeImage from '@/sites/tari-dot-com/pages/BridgesPage/images/bridge.jpg';

export default function BridgesPage() {
    return (
        <Wrapper>
            <Holder>
                <Header>Tari Universe Bridge User Guide and FAQs</Header>
                <Image
                    src={BridgeImage.src}
                    alt="A photgraph of a futuristic looking bridge, with an encircling outer support. People walk across it over calm waters."
                />
                <ImageCredit>
                    <small>
                        Image credit <a href="https://unsplash.com/@khodzinskyi">Vitalii Khodzinskyi</a>
                    </small>
                </ImageCredit>
                <Question>
                    <Title>What are the Tari Bridges?</Title>
                    <Answer>
                        <p>
                            The Tari Bridges allow you to wrap your XTM (Tari’s Layer 1 coin) as wXTM on Ethereum, or
                            TARI from the <a href="/ootle">Ootle</a> as wTARI on{' '}
                            <a href="https://www.base.org/">Base, an Ethereum L2</a>. These two-way bridges also allow
                            you to unwrap (redeem) wXTM and wTARI for the raw assets on the Tari L1 and Ootle,
                            respectively.
                        </p>
                    </Answer>
                </Question>
                <Question>
                    <Title>What wallets can I use to send my XTM and TARI?</Title>
                    <Answer>
                        <p>
                            Only the <strong>Tari Universe wallet</strong> currently works with the bridge to wrap XTM
                            and TARI. If you have XTM on any other wallet, you must send it to your Tari Universe
                            desktop wallet by:
                        </p>
                        <ol>
                            <li>
                                Downloading and installing <a href="/downloads">Tari Universe</a>
                            </li>
                            <li>
                                Selecting the appropriate layer wallet menu in the sidebar, either the &apos;Layer
                                2&apos; menu for TARI represented by interlinking circles, or the base wallet menu for
                                XTM as represented by a fractal cube.
                            </li>
                            <li>Hitting the receive button to get your newly created wallet’s address</li>
                            <li>Securely sending your XTM or TARI to this wallet</li>
                            <li>
                                Bridging XTM to wXTM, or TARI to wTARI using the Bridge feature, represented by cycling
                                arrows in the sidebar.
                            </li>
                        </ol>
                    </Answer>
                </Question>
                <Question>
                    <Title>Where will my wXTM or wTARI go?</Title>
                    <Answer>
                        <p>You’ll be prompted to connect your Ethereum wallet before bridging.</p>
                        <p>
                            Once the bridge is complete, your wXTM will be delivered to that wallet address. Please{' '}
                            <strong>
                                never share your wallet’s private seed phrase — no Tari contributors will ever ask for
                                it.
                            </strong>
                        </p>
                    </Answer>
                </Question>
                <Question>
                    <Title>What’s the minimum amount I can bridge?</Title>
                    <Answer>
                        <p>
                            The minimum amount you may bridge is <strong>1000</strong> of either XTM or TARI.
                        </p>
                    </Answer>
                </Question>
                <Question>
                    <Title>How much are the fees?</Title>
                    <Answer>
                        <p>
                            A flat <strong>0.5% fee</strong> applies to every bridge transaction. This covers all costs,
                            including Ethereum gas fees.
                        </p>
                    </Answer>
                </Question>
                <Question>
                    <Title>How long does bridging take?</Title>
                    <Answer>
                        <ol>
                            <li>
                                For <strong>1,000 – 100,000 XTM</strong>, bridging usually takes between a few minutes
                                and 12 hours, depending on network traffic.
                            </li>
                            <li>
                                For larger amounts, amounts may need to wait longer for manual verification by the
                                bridge maintainers. Expect a couple of business days.
                            </li>
                        </ol>
                    </Answer>
                </Question>
                <Question>
                    <Title>How do I track the status of my bridge?</Title>
                    <Answer>
                        <p>
                            The status of your bridging request should show in the Tari Universe app, on the Bridging
                            menu. In the event it does not, you can check an explorer for your chain, such as
                            <a href="https://etherscan.io/">Etherscan for wXTM and Ethereum</a> or
                            <a href="https://base.blockscout.com/">Blockscout for wTARI and Base</a>.
                        </p>
                        <p>
                            The transaction will show there once it’s complete, even if the Tari Universe UI hasn’t yet
                            updated.
                        </p>
                    </Answer>
                </Question>
                <Question>
                    <Title>
                        The explorer shows the bridge is complete, but I don’t see my wXTM or wTARI in my wallet?
                    </Title>
                    <Answer>
                        <p>Don’t worry — you probably just need to add the relevant token manually to your wallet.</p>
                        <p>To do this:</p>
                        <ol>
                            <li>Open your wallet (e.g. MetaMask)</li>
                            <li>Click “Import Token”, “Add Custom Token”, or a similar menu item</li>
                            <li>
                                Paste the official wXTM contract address:{' '}
                                <code>0xfD36fA88bb3feA8D1264fc89d70723b6a2B56958</code>
                            </li>
                            <li>
                                ...or the official wTARI contract address:{' '}
                                <code>0x715BAa6783d269D142C74b479f091133261c33a2</code>
                            </li>
                        </ol>
                    </Answer>
                </Question>
            </Holder>
        </Wrapper>
    );
}
