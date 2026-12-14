/* eslint-disable react/prop-types, react-hooks/exhaustive-deps */

import { useEffect, useState } from "react"
import { Icon } from "@iconify/react/dist/iconify.js";
import round from "/round.svg"
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { checkMatch, getMyPerks, getPlans, getTourPayLink, payDues, payTraining, setAutoRenew } from "../../libs/api/api.endpoints";
import { monthsLabel, savingPercent, trainingPrice } from "../../libs/trainingPrice";
import { MembershipAction } from "../membership";
import "../../libs/styles/checkout-v5.css";
import { perkIncluded } from "../../libs/membership-plans";
import { usePerks } from "../../libs/hooks/use-perks";

export function BillingContent({ setAction }) {
    // The tiers' benefit lists, written from the admin's perk numbers.
    const { plans } = usePerks();
    const [opens, setOpens] = useState(false)
    return (
        <div className="topWrapContent billingChoice billingChoiceMembership">
            <div className="firste ebound eSplit">

                <button className="toHeader" type="button" aria-expanded={opens} onClick={() => { setOpens(!opens) }}>
                    <span className="billingChoiceIcon"><Icon icon="solar:users-group-rounded-linear" /></span>
                    <span className="billingChoiceCopy">
                        <small>ATP MEMBERSHIP</small>
                        <h2>Membership packages</h2>
                        <span>Unlock club access, member benefits and priority tournament entry.</span>
                    </span>
                    <Icon icon="iconamoon:arrow-down-2-bold" width="24" height="24" style={{
                        transform: opens ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 0.3s ease-in-out"
                    }} />
                </button>
                <p className="billingChoiceHint">Choose a new membership below whenever you are ready to join or switch plans.</p>

                {
                    opens && (
                        <div className="billBox">
                            <div className="prices">
                                {
                                    plans.map((item, index) => {
                                        return (
                                            <div className="boxP" key={item.title}>
                                                {
                                                    item.extra != "" && (
                                                        <div className="tag"
                                                            style={{
                                                                background:
                                                                    index === 2 ?
                                                                        "#0A3DBF" :
                                                                        index === 3 ?
                                                                            "#6F2CCD" : ""
                                                            }}
                                                        >
                                                            <p>{item.extra}</p>
                                                        </div>
                                                    )
                                                }
                                                <div className="planBox"
                                                    style={{
                                                        background: index === 1 ?
                                                            "linear-gradient(-180deg, #0AC271 0%, #0A91C2 100%)" :
                                                            index === 2 ?
                                                                "linear-gradient(-180deg, #0A93BF 41.83%, #0A3DBF 100%)" :
                                                                index === 3 ?
                                                                    "linear-gradient(-180deg, #0A45BF 0%, #6F2CCD 100%)" : ""
                                                    }}
                                                >
                                                    <div className="headerPlan">
                                                        <h2>{item.title}</h2>
                                                    </div>
                                                    <div className="contentList">
                                                        {
                                                            item.content.map((perk, i) => {
                                                                return (
                                                                    <div key={perk} className="priceListBox">
                                                                        <div className="pDot">
                                                                            <img src={round} alt="" />
                                                                        </div>

                                                                        {
                                                                            !perkIncluded(item, i) ? (
                                                                                <p className="pContent" style={{
                                                                                    textDecoration: "line-through",
                                                                                    opacity: ".6",
                                                                                }}>
                                                                                    {perk}
                                                                                </p>
                                                                            ) : (
                                                                                <p className="pContent">
                                                                                    {perk}
                                                                                </p>
                                                                            )
                                                                        }

                                                                    </div>
                                                                )
                                                            })
                                                        }
                                                    </div>
                                                </div>
                                                <div className="groupActionBase">
                                                    <div className="priceBoxNum"
                                                        style={{
                                                            background: index === 1 ?
                                                                "#0A91C2" :
                                                                index === 2 ?
                                                                    "#0A3DBF" :
                                                                    index === 3 ?
                                                                        "#6F2CCD" : ""
                                                        }}
                                                    >
                                                        <div className="notch"
                                                            style={{
                                                                boxShadow: index === 1 ?
                                                                    `-12px -12px 0px 10px #0A91C2` :
                                                                    index === 2 ?
                                                                        "-12px -12px 0px 10px #0A3DBF" :
                                                                        index === 3 ?
                                                                            "-12px -12px 0px 10px #6F2CCD" : ""
                                                            }}
                                                        ></div>

                                                        <h2>₦{Number(item.priceNGN).toLocaleString("en-NG")} / ${item.priceUSD}</h2>
                                                        <p>{item.duration || "per month"}</p>
                                                    </div>

                                                    <button type="button" className="priceButton" onClick={() => {
                                                        setAction({
                                                            key: item.duration,
                                                            type: "Membership Package",
                                                            plan: item.title,
                                                            price: item.priceNGN,
                                                            duration: item.duration
                                                        })
                                                    }}>
                                                        <p style={{ fontSize: ".9rem" }}>{index <= 0 ? "Free " : "Join"}</p>
                                                    </button>
                                                </div>

                                            </div>
                                        )
                                    })
                                }
                            </div>
                        </div>
                    )
                }
            </div>
        </div>
    )
}


/**
 * Training on the player dashboard: the same plan → coach → duration steps as the
 * public membership pages, opening the payment summary in place at the end.
 */
export function BillingContent2({ setAction }) {
    const [opens, setOpens] = useState(false);
    const { data: plans = [], isLoading } = useQuery({ queryKey: ["membershipPlans"], queryFn: getPlans });

    return (
        <div className="topWrapContent billingChoice billingChoiceTraining">
            <div className="firste ebound eSplit">
                <button className="toHeader" type="button" aria-expanded={opens} onClick={() => setOpens(!opens)}>
                    <span className="billingChoiceIcon"><Icon icon="solar:tennis-2-linear" /></span>
                    <span className="billingChoiceCopy">
                        <small>COURT DEVELOPMENT</small>
                        <h2>Training packages</h2>
                        <span>Pick a plan, choose your coach and set how long you want to train.</span>
                    </span>
                    <Icon icon="iconamoon:arrow-down-2-bold" width="24" height="24" style={{ transform: opens ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.3s ease-in-out" }} />
                </button>

                {opens && (
                    <div className="trainingBuilderSlot">
                        {isLoading ? (
                            <p className="billingChoiceHint">Loading training packages…</p>
                        ) : plans.length ? (
                            <MembershipAction planData={plans} type="all" embedded onCheckout={setAction} />
                        ) : (
                            <p className="billingChoiceHint">No training packages are on sale right now. Please check back shortly.</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

const naira = (value) => {
    const amount = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
    return Number.isFinite(amount) ? amount : 0;
};
const KIND_LABELS = { "Membership Package": "Membership", "Training Package": "Training package" };
const LONG_DATE = { year: "numeric", month: "short", day: "numeric" };

/** The review-and-pay sheet for memberships, training packages and tournament tickets. */
export function BillingSummary({ action, dataFn, payDataRec, subData }) {
    const [status, setStatus] = useState(false);
    const [loading, setLoading] = useState(false);
    const [paymentError, setPaymentError] = useState("");
    const [payData, setPayData] = useState({
        key: dataFn.key,
        type: dataFn.type || "Membership Package",
        plan: dataFn.plan || "Free Plan",
        price: dataFn.price,
        // A plan chosen on the membership builder arrives with its duration already picked.
        planType: Number(dataFn.planType ?? 0),
        autoRenew: false,
    });
    // Training: any number of months up to the package's limit (older links carry a tier index instead).
    const initialTiers = Array.isArray(dataFn.price) ? dataFn.price : [];
    const [months, setMonths] = useState(() => Math.max(1, Number(dataFn.months) || initialTiers[Number(dataFn.planType ?? 0)]?.months || 1));
    const maxMonths = Math.max(1, Number(dataFn.maxMonths) || 12, ...initialTiers.map((t) => t.months));

    const isTicket = payData.key === "Ticket";
    const isTraining = !isTicket && payData.type === "Training Package";
    const isMembership = !isTicket && payData.type === "Membership Package";
    const tiers = isTraining && Array.isArray(dataFn.price) ? dataFn.price : [];
    // The player's own perks: whether they're Premium right now, and the member discounts.
    const { data: mine } = useQuery({ queryKey: ["myPerks"], queryFn: getMyPerks, staleTime: 60_000, retry: false });
    const onMembership = mine ? mine.premium : subData?.data?.membership?.status === "Paid";
    const memberDiscount = !onMembership ? 0
        : isTraining ? (Number(dataFn.memberDiscount) || payDataRec?.packages?.[payData.key]?.discount || mine?.perks?.trainingDiscount || 0)
        : isTicket ? (mine?.perks?.tournamentDiscount || 0)
        : 0;
    // Members-first: a non-member can't register until the tournament opens to everyone.
    const opensAt = isTicket && dataFn.publicRegistrationAt ? new Date(dataFn.publicRegistrationAt) : null;
    const membersOnly = Boolean(opensAt && opensAt.getTime() > Date.now() && mine && !mine.premium);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const closeOnEscape = (event) => { if (event.key === "Escape") action(false); };
        window.addEventListener("keydown", closeOnEscape);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, []);

    useEffect(() => {
        if (dataFn.key !== "Ticket" || !dataFn._id || !dataFn.userData?._id) return;
        checkMatch({ tournament: dataFn._id, user: dataFn.userData._id })
            .then((checkData) => setStatus(Boolean(checkData?.match)))
            .catch(() => setStatus(false));
    }, [dataFn]);

    // When the plan ends or renews, worked out from the chosen duration.
    const endDate = (() => {
        const date = new Date();
        if (isMembership) {
            if (payData.key === "monthly") date.setMonth(date.getMonth() + 1);
            else if (payData.key === "quarterly") date.setMonth(date.getMonth() + 3);
            else if (payData.key === "yearly") date.setFullYear(date.getFullYear() + 1);
            else return "";
        } else if (isTraining) {
            date.setMonth(date.getMonth() + months);
        } else {
            return "";
        }
        return date.toLocaleDateString("en-US", LONG_DATE);
    })();

    const quote = isTraining ? trainingPrice(tiers, months) : null;
    const basePrice = isTraining ? (quote?.price || 0) : naira(dataFn.price);
    const total = Math.round(basePrice * (1 - memberDiscount / 100));
    const saving = basePrice - total;

    const alreadyHas = isTicket
        ? status
        : isTraining
            ? subData?.data?.training?.status === "Paid"
            : subData?.data?.membership?.status === "Paid";
    const alreadyLabel = isTicket ? "You're already registered" : isTraining ? "You're already on a training package" : "You're already on a membership";

    async function handleSubmit() {
        setPaymentError("");
        setLoading(true);
        try {
            let authorizationUrl;

            if (isTicket) {
                authorizationUrl = await getTourPayLink(dataFn._id);
            }

            if (isTraining) {
                if (!quote) throw new Error("Choose how long you want to train.");
                const payLink = await payTraining(payData.key, `${months}months`, dataFn.coachId);
                authorizationUrl = payLink?.paystackResponse?.data?.authorization_url;
            }

            if (isMembership) {
                await setAutoRenew(payData.autoRenew);
                const payLink = await payDues(payData.key, payData.autoRenew);
                authorizationUrl = payLink?.paystackResponse?.data?.authorization_url;
            }

            if (!authorizationUrl) {
                throw new Error("The payment provider did not return a checkout link. Please try again.");
            }

            window.location.assign(authorizationUrl);
        } catch (err) {
            console.error(err);
            setPaymentError(err.message || "Payment could not be started. Please try again.");
            setLoading(false);
        }
    }

    const title = isTicket ? dataFn.type : dataFn.plan;
    const kind = isTicket ? "Tournament ticket" : (KIND_LABELS[payData.type] || payData.type);

    return (
        <div className="checkoutScrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && action(false)}>
            <div className="checkoutSheet" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
                <header className="checkoutHead">
                    <div>
                        <small><Icon icon="solar:lock-keyhole-minimalistic-linear" /> Secure checkout</small>
                        <h2 id="checkout-title">Review &amp; pay</h2>
                    </div>
                    <button type="button" className="checkoutClose" aria-label="Close payment summary" onClick={() => action(false)}>
                        <Icon icon="solar:close-circle-linear" />
                    </button>
                </header>

                <div className="checkoutBody">
                    <div className="checkoutItem">
                        <span className="checkoutKind">{kind}</span>
                        <h3>{title}</h3>
                        {dataFn.message && <p>{dataFn.message}</p>}

                        {isTraining && (
                            <div className={`checkoutCoach${dataFn.coachName ? "" : " isPending"}`}>
                                <span className="checkoutCoachPhoto">
                                    {dataFn.coachImage ? <img src={dataFn.coachImage} alt="" /> : <Icon icon="solar:user-rounded-linear" />}
                                </span>
                                <span>
                                    <small>Your coach</small>
                                    <strong>{dataFn.coachName || "Assigned by ATP after payment"}</strong>
                                </span>
                            </div>
                        )}

                        {memberDiscount > 0 && (
                            <p className="checkoutPerk"><Icon icon="solar:tag-price-linear" /> Premium member price: {memberDiscount}% off applied</p>
                        )}
                    </div>

                    <div className="checkoutOrder">
                        {isTraining && maxMonths > 1 && (
                            <fieldset className="checkoutDurations">
                                <legend>Duration</legend>
                                <div className="checkoutStepper">
                                    <button type="button" aria-label="One month less" disabled={months <= 1} onClick={() => setMonths((m) => Math.max(1, m - 1))}><Icon icon="solar:minus-circle-linear" /></button>
                                    <output aria-live="polite">{monthsLabel(months)}</output>
                                    <button type="button" aria-label="One month more" disabled={months >= maxMonths} onClick={() => setMonths((m) => Math.min(maxMonths, m + 1))}><Icon icon="solar:add-circle-linear" /></button>
                                </div>
                            </fieldset>
                        )}

                        {isMembership && (
                            <label className="checkoutToggle">
                                <span>
                                    <strong>Auto-renew</strong>
                                    <small>Renew automatically so your membership never lapses.</small>
                                </span>
                                <input
                                    type="checkbox"
                                    name="autoRenew"
                                    checked={payData.autoRenew}
                                    onChange={(event) => setPayData((prev) => ({ ...prev, autoRenew: event.target.checked }))}
                                />
                            </label>
                        )}

                        <dl className="checkoutLines">
                            {isTraining && quote && (
                                <>
                                    <div><dt>₦{Math.round(quote.perMonth).toLocaleString()} × {monthsLabel(months)}</dt><dd>₦{quote.fullPrice.toLocaleString()}</dd></div>
                                    {quote.bundle && <div><dt>Save {savingPercent(quote)}% on {monthsLabel(months)}</dt><dd>−₦{(quote.fullPrice - quote.price).toLocaleString()}</dd></div>}
                                </>
                            )}
                            {endDate && <div><dt>{isMembership ? "Renews on" : "Ends on"}</dt><dd>{endDate}</dd></div>}
                            {saving > 0 && <div><dt>Member saving</dt><dd>−₦{saving.toLocaleString()}</dd></div>}
                            <div className="checkoutTotal"><dt>Total</dt><dd>₦{total.toLocaleString()}</dd></div>
                        </dl>

                        {membersOnly && (
                            <p className="checkoutPerk isLocked"><Icon icon="solar:crown-star-linear" /> Premium members are registering first. This opens to everyone on {opensAt.toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}. <Link to="/u/billings">Go Premium</Link> to register now.</p>
                        )}
                        <button type="button" className="checkoutPay" disabled={loading || alreadyHas || membersOnly} onClick={handleSubmit}>
                            {alreadyHas ? alreadyLabel : loading ? "Opening Paystack…" : <>Pay ₦{total.toLocaleString()} <Icon icon="solar:arrow-right-up-linear" /></>}
                        </button>
                        {paymentError && <p className="checkoutError" role="alert">{paymentError}</p>}
                        <p className="checkoutNote"><Icon icon="solar:shield-check-linear" /> You&apos;ll finish payment securely on Paystack.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
