/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getCoaches, getPlans } from "../libs/api/api.endpoints";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { PageHero } from "../components/system/system";
import { billingCheckoutPath, isSignedIn } from "../libs/membership-plans";
import { coachMeta, monthsLabel, quickMonths, savingPercent, trainingPrice } from "../libs/trainingPrice";
import adultImage from "../assets/brand/pro-serve.jpg";
import childrenImage from "../assets/brand/youth-training.jpg";
import comboImage from "../assets/brand/club-community.jpg";
import "../libs/styles/training-flow-v5.css";

const money = (value) => `₦${Number(value || 0).toLocaleString()}`;
const termLabel = (months) =>
  months === 1 ? "per month" : `for ${months} months`;
const LEVEL_LABELS = {
  kids: "Juniors",
  regular: "All levels",
  standard: "All levels",
  amateur: "Amateur",
  professional: "Performance",
};

/**
 * Splits the packages into the ones this page is for and the special ones.
 *
 * Special plans cover more than one player, so they are worth seeing from every page
 * rather than only from /membership/combo. When an admin has not assigned anything to
 * this page yet (or the page shows every audience, as the player dashboard does), the
 * main group is every standard plan.
 */
function planGroups(plans, type) {
  const mine = type === "all" ? [] : plans.filter((item) => item.audience === type);
  const main = mine.length ? mine : plans.filter((item) => !item.isSpecial);
  const extras = plans.filter((item) => item.isSpecial && !main.includes(item));
  return { main, extras };
}

/**
 * The coaches a plan offers: an explicit list when the admin pinned one, otherwise the
 * coaches of the plan's levels, otherwise everyone. Pinned coaches that no longer exist
 * are simply skipped.
 */
function coachesForPlan(plan, coaches) {
  if (!plan) return [];
  const ids = Array.isArray(plan.coachIds) ? plan.coachIds : [];
  if (ids.length) return coaches.filter((item) => ids.includes(String(item._id)));
  const levels = Array.isArray(plan.filterPrams) ? plan.filterPrams : [];
  return levels.length ? coaches.filter((item) => levels.includes(item.level)) : coaches;
}

function PlanCard({ item, selected, onSelect, coachCount }) {
  const opening = item.billingPlans[0];
  // The headline is the shortest term; the rows below it are the longer commitments, so
  // no figure is printed twice.
  const longer = item.billingPlans.slice(1);
  return (
    <button
      type="button"
      className={`planCard${selected ? " isSelected" : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="planShotWrap">
        {item.planImage ? <img className="planShot" src={item.planImage} alt="" /> : <span className="planShot planShotEmpty"><Icon icon="solar:tennis-2-linear" /></span>}
        <span className="planTag">{item.planLabel}</span>
      </span>
      <span className="planBody">
        <h3>{item.planName}</h3>
        <span className="planRate">
          <strong>{item.planPrice ? money(item.planPrice) : "Coach priced"}</strong>
          {opening && item.planPrice ? <em>{termLabel(opening.interval)}</em> : null}
        </span>
        <span className="planText">{item.description}</span>
        {/* Always rendered, even empty, so every card has the same rows. */}
        <ul className="planTerms">
          {longer.map((tier) => (
            <li key={tier._id}>
              <span>{tier.interval} months</span>
              <strong>{money(tier.billingPrice)}</strong>
            </li>
          ))}
        </ul>
        <span className="planMeta">
          <Icon icon="solar:user-id-linear" />
          {coachCount > 0
            ? `${coachCount} coach${coachCount === 1 ? "" : "es"} available`
            : "Coach assigned by ATP"}
        </span>
      </span>
      <span className="planPick">
        {selected ? "Selected" : "Select plan"}
        <Icon icon={selected ? "solar:check-circle-bold" : "solar:arrow-right-linear"} />
      </span>
    </button>
  );
}

function CoachChoice({ coach, selected, onSelect }) {
  return (
    <button
      type="button"
      className={`coachChoice${selected ? " isSelected" : ""}`}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="coachChoicePhoto">
        {coach.imageUrl ? (
          <img src={coach.imageUrl} alt={coach.coachName} />
        ) : (
          <span>{coach.coachName?.trim().charAt(0)}</span>
        )}
        {LEVEL_LABELS[coach.level] && <small>{LEVEL_LABELS[coach.level]}</small>}
      </span>
      <span className="coachChoiceBody">
        <h3>{coach.coachName?.trim()}</h3>
        {coachMeta(coach) && <span className="coachChoiceMeta">{coachMeta(coach)}</span>}
        {coach.specialties?.length > 0 && <span className="coachChoiceTags">{coach.specialties.slice(0, 3).map((s) => <i key={s}>{s}</i>)}</span>}
        <span className="coachChoiceBio">{coach.bioInfo?.trim()}</span>
      </span>
      <span className="coachChoicePick">
        {selected ? "Your coach" : "Choose coach"}
        <Icon icon={selected ? "solar:check-circle-bold" : "solar:arrow-right-linear"} />
      </span>
    </button>
  );
}

/**
 * Step-by-step training checkout: plan, then the coaches that plan offers, then duration.
 *
 * Used on the public membership pages, where it hands the choice to the billing page, and
 * inside the player dashboard, where `onCheckout` opens the payment summary directly.
 */
export function MembershipAction({ planData = [], type = "adult", onCheckout, embedded = false }) {
  const copy = useCopy();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState(null);
  const [coach, setCoach] = useState(null);
  const [months, setMonths] = useState(1);
  const { data: coaches = [] } = useQuery({
    queryKey: ["coachesMem"],
    queryFn: getCoaches,
  });
  const { main, extras } = useMemo(() => planGroups(planData, type), [planData, type]);
  const filteredCoaches = useMemo(() => coachesForPlan(plan, coaches), [coaches, plan]);
  const needsCoach = filteredCoaches.length > 0;
  // Choosing only makes sense between two or more coaches. A plan with one coach gets that
  // coach automatically, and a plan with none is assigned by ATP, so neither shows the step.
  const hasCoachChoice = filteredCoaches.length > 1;
  const chosenCoach = hasCoachChoice ? coach : filteredCoaches[0] || null;
  const stepIds = hasCoachChoice ? ["plan", "coach", "duration"] : ["plan", "duration"];
  const current = stepIds[Math.min(step, stepIds.length - 1)];

  // Any length from 1 month to the package's limit; see libs/trainingPrice.
  const tiers = plan?.tiers || [];
  const maxMonths = plan?.maxMonths || 12;
  const quote = trainingPrice(tiers, months);
  const total = quote?.price || 0;

  const signedIn = isSignedIn();

  const choosePlan = (item) => {
    setPlan(item);
    setMonths(1);
    setCoach(null);
  };

  const goTo = (next) => {
    setStep(next);
    // Keep the step's heading in view, which matters most on phones.
    window.requestAnimationFrame(() =>
      document.querySelector(".membershipBuilder")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  /**
   * Hands the chosen package to the payment summary. On the public pages that is the billing
   * page's summary (a visitor signs up first and is returned to it); in the dashboard the
   * summary opens in place.
   */
  const continueToCheckout = () => {
    const payload = {
      key: plan?.slug,
      type: "Training Package",
      plan: plan?.planName,
      price: (plan?.billingPlans || []).map((tier) => ({
        months: tier.interval,
        price: tier.billingPrice,
        dollarPrice: tier.dollarPrice || 0,
      })),
      planType: 0,
      months,
      maxMonths,
      memberDiscount: plan?.memberDiscount || 0,
      duration: monthsLabel(months),
      message: plan?.description,
      coachId: chosenCoach?._id,
      coachName: chosenCoach?.coachName?.trim(),
      coachImage: chosenCoach?.imageUrl,
    };
    if (onCheckout) onCheckout(payload);
    else navigate(billingCheckoutPath(payload));
  };

  const STEP_LABELS = { plan: "Choose plan", coach: "Choose coach", duration: "Set duration" };
  const steps = stepIds.map((id) => STEP_LABELS[id]);
  const canContinue = (current === "plan" && plan) || (current === "coach" && coach);

  return (
    <section className={`membershipBuilder${embedded ? " isEmbedded" : " pagePad"}`}>
      <header>
        <span>STEP {step + 1} OF {steps.length}</span>
        <ol>
          {steps.map((label, index) => (
            <li key={label}>
              <button
                type="button"
                className={step === index ? "active" : step > index ? "done" : ""}
                aria-current={step === index ? "step" : undefined}
                disabled={index > step}
                onClick={() => index < step && goTo(index)}
              >
                <i>{step > index ? <Icon icon="solar:check-circle-bold" /> : index + 1}</i>
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {current === "plan" && (
        <div className="membershipStep">
          <div className="membershipStepIntro">
            <small>{embedded ? "TRAINING PACKAGES" : `${type.toUpperCase()} MEMBERSHIP`}</small>
            <h2>{copy("membership.step.plan.title", "Choose how you want to play.")}</h2>
            <p>
              {copy(
                "membership.step.plan.text",
                "Every plan connects you to the ATP community. Select the level of coaching and access that fits your goals.",
              )}
            </p>
          </div>
          {!planData.length ? (
            <p className="pageState">{copy("membership.empty.plans", "Membership plans are being prepared.")}</p>
          ) : (
            <div className="planGroups">
              <div className="planChoiceGrid">
                {main.map((item) => (
                  <PlanCard
                    key={item._id}
                    item={item}
                    selected={plan?._id === item._id}
                    onSelect={() => choosePlan(item)}
                    coachCount={coachesForPlan(item, coaches).length}
                  />
                ))}
              </div>
              {extras.length > 0 && (
                <div>
                  <header className="planGroupHead">
                    <h3>{copy("membership.special.title", "Special plans")}</h3>
                    <p>
                      {copy(
                        "membership.special.text",
                        "Built for more than one player — families and couples train on a single plan.",
                      )}
                    </p>
                  </header>
                  <div className="planChoiceGrid">
                    {extras.map((item) => (
                      <PlanCard
                        key={item._id}
                        item={item}
                        selected={plan?._id === item._id}
                        onSelect={() => choosePlan(item)}
                        coachCount={coachesForPlan(item, coaches).length}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {current === "coach" && (
        <div className="membershipStep">
          <div className="membershipStepIntro">
            <small>{copy("membership.step.coach.eyebrow", "PERSONAL SUPPORT")}</small>
            <h2>{copy("membership.step.coach.title", "Pick your coach.")}</h2>
            <p>
              {needsCoach
                ? `These coaches teach the ${plan?.planName} plan. Choose the one who fits the way you want to develop.`
                : copy("membership.step.coach.text", "Choose the coaching profile that best matches your plan and the way you want to develop.")}
            </p>
          </div>
          {needsCoach ? (
            <div className="coachPickGrid">
              {filteredCoaches.map((item) => (
                <CoachChoice
                  key={item._id}
                  coach={item}
                  selected={coach?._id === item._id}
                  onSelect={() => setCoach(item)}
                />
              ))}
            </div>
          ) : (
            <div className="coachChoiceEmpty">
              <Icon icon="solar:users-group-rounded-linear" />
              <div>
                <h3>ATP will pair you with a coach.</h3>
                <p>
                  Coaches for the {plan?.planName} plan are being finalised. Continue, and ATP will assign your coach
                  as soon as your payment is confirmed.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {current === "duration" && (
        <div className="membershipStep">
          <div className="membershipStepIntro">
            <small>{copy("membership.step.duration.eyebrow", "COMMITMENT")}</small>
            <h2>{copy("membership.step.duration.title", "Set your training rhythm.")}</h2>
            <p>{copy("membership.step.duration.text", "Longer plans reward consistency with better value.")}</p>
          </div>
          <div className="durationPicker">
            <div className="durationPick">
              <p className="durationLabel">How long do you want to train?</p>
              <div className="durationQuick" role="group" aria-label="Common lengths">
                {quickMonths(tiers, maxMonths).map((m) => {
                  const q = trainingPrice(tiers, m);
                  return (
                    <button key={m} type="button" className={months === m ? "selected" : ""} aria-pressed={months === m} onClick={() => setMonths(m)}>
                      <span>{monthsLabel(m)}</span>
                      {q?.bundle && <em>Save {savingPercent(q)}%</em>}
                    </button>
                  );
                })}
              </div>
              <div className="durationStepper">
                <button type="button" aria-label="One month less" disabled={months <= 1} onClick={() => setMonths((m) => Math.max(1, m - 1))}>
                  <Icon icon="solar:minus-circle-linear" />
                </button>
                <output aria-live="polite"><b>{months}</b> {months === 1 ? "month" : "months"}</output>
                <button type="button" aria-label="One month more" disabled={months >= maxMonths} onClick={() => setMonths((m) => Math.min(maxMonths, m + 1))}>
                  <Icon icon="solar:add-circle-linear" />
                </button>
              </div>
              <small className="durationHint">Choose any length from 1 to {maxMonths} months.</small>
            </div>
            <aside className="durationSummary">
              <small>YOUR TRAINING</small>
              <h3>{plan?.planName}</h3>
              <p>{chosenCoach?.coachName?.trim() || "Coach assigned by ATP"} · {monthsLabel(months)}</p>
              {!hasCoachChoice && chosenCoach && (
                <small className="planNote">{chosenCoach.coachName?.trim()} is the coach for this plan.</small>
              )}
              <dl>
                <div><dt>{money(quote?.perMonth || 0)} × {monthsLabel(months)}</dt><dd>{money(quote?.fullPrice || 0)}</dd></div>
                {quote?.bundle && <div className="isSaving"><dt>Save {savingPercent(quote)}% on {monthsLabel(months)}</dt><dd>−{money(quote.fullPrice - quote.price)}</dd></div>}
                <div className="isTotal"><dt>Total</dt><dd>{money(total)}</dd></div>
              </dl>
              {plan?.memberDiscount > 0 && (
                <small className="planNote">Premium members get a further {plan.memberDiscount}% off at checkout.</small>
              )}
              {plan?.priceInfo && <small className="planNote">{plan.priceInfo}</small>}
            </aside>
          </div>
        </div>
      )}

      <footer>
        <button type="button" onClick={() => goTo(Math.max(0, step - 1))} disabled={step === 0}>
          <Icon icon="solar:arrow-left-linear" /> Back
        </button>
        {step < steps.length - 1 ? (
          <button type="button" className="primary" disabled={!canContinue} onClick={() => goTo(step + 1)}>
            Continue <Icon icon="solar:arrow-right-linear" />
          </button>
        ) : (
          <button type="button" className="primary" disabled={!quote} onClick={continueToCheckout}>
            {onCheckout || signedIn ? "Continue to payment" : "Create account & continue"}{" "}
            <Icon icon="solar:arrow-right-up-linear" />
          </button>
        )}
      </footer>
    </section>
  );
}

function MembershipPage({ type, titleKey, titleFallback, image }) {
  const copy = useCopy();
  const { data: plans = [] } = useQuery({
    queryKey: ["membershipPlans"],
    queryFn: getPlans,
  });
  return (
    <main className="editorialPage membershipV3">
      <PageHero
        eyebrow={`${type} membership`}
        title={<Lines>{copy(titleKey, titleFallback)}</Lines>}
        text={copy(
          "membership.hero.text",
          "Choose a plan, pair with a coach and build a routine that keeps your game moving.",
        )}
        image={image}
        compact
      />
      <MembershipAction planData={plans} type={type} />
    </main>
  );
}

export function ChildrenMembership() {
  return (
    <MembershipPage
      type="children"
      titleKey="membership.children.title"
      titleFallback={"A strong start\nfor young players."}
      image={childrenImage}
    />
  );
}
export function AdultMembership() {
  return (
    <MembershipPage
      type="adult"
      titleKey="membership.adult.title"
      titleFallback={"Make tennis\npart of your week."}
      image={adultImage}
    />
  );
}
export function ComboMembership() {
  return (
    <MembershipPage
      type="combo"
      titleKey="membership.combo.title"
      titleFallback={"Train together.\nGrow together."}
      image={comboImage}
    />
  );
}
