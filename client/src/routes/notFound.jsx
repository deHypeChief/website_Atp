import { Link, useLocation } from "react-router-dom";
import { Icon } from "@iconify/react";
import { AtpButton, Heading, Label, StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";

// Places people most often mean to reach, so a wrong link still gets them somewhere useful.
const WAYS_BACK = [
    { to: "/tournaments", title: "Tournaments", text: "Dates, entry and the live draw." },
    { to: "/coaching", title: "Coaching", text: "Find a coach and book a session." },
    { to: "/membership/adult", title: "Membership", text: "Plans for adults and juniors." },
    { to: "/news", title: "News", text: "Results and stories from the club." },
];

export default function NotFound() {
    const { pathname } = useLocation();
    return (
        <main className="clubNotFound">
            <section className="nfCourt">
                <StockPhoto photo={STOCK.netAndBalls} className="nfPic" eager />
                <div className="nfShade" />
                {/* The line call: a ball mark that just misses the baseline. */}
                <svg className="nfLine" viewBox="0 0 400 120" aria-hidden="true">
                    <line x1="0" y1="60" x2="400" y2="60" />
                    <ellipse cx="262" cy="83" rx="17" ry="9" />
                </svg>
                <div className="nfText atpShell">
                    <Label>Error 404 · Line call</Label>
                    <p className="nfCall" aria-hidden="true">Out</p>
                    <Heading as="h1">That one landed out.</Heading>
                    <p className="nfLead">There&apos;s no page at <code>{pathname}</code>. It may have moved, or the link has a typo.</p>
                    <div className="nfActions">
                        <AtpButton to="/">Back to the home page</AtpButton>
                        <AtpButton to="/contact" variant="line">Contact us</AtpButton>
                    </div>
                </div>
            </section>
            <section className="nfWays clubLight">
                <div className="atpShell">
                    <Label>Where to next</Label>
                    <ul>
                        {WAYS_BACK.map(way => (
                            <li key={way.to}>
                                <Link to={way.to}>
                                    <strong>{way.title}</strong>
                                    <span>{way.text}</span>
                                    <Icon icon="solar:arrow-right-up-linear" aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>
        </main>
    );
}
