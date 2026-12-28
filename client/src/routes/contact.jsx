import { useState } from "react";
import { Icon } from "@iconify/react";
import { useCopy } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, PageHero } from "../components/system/system";
import communityImage from "../assets/brand/club-community.jpg";

export default function ContactUs(){const copy=useCopy();const email=copy("contact.hero.email","admin@atpinternational.org");const intents=[{id:"play",icon:"solar:tennis-2-linear",title:copy("contact.intent.play.title","I want to play"),text:copy("contact.intent.play.text","Training, membership or tournaments")},{id:"coach",icon:"solar:user-heart-rounded-linear",title:copy("contact.intent.coach.title","I want to coach"),text:copy("contact.intent.coach.text","Join the ATP coaching team")},{id:"support",icon:"solar:help-linear",title:copy("contact.intent.support.title","I need support"),text:copy("contact.intent.support.text","Help with my account or booking")}];const [intent,setIntent]=useState("play");const [form,setForm]=useState({name:"",email:"",phone:"",message:""});const submit=e=>{e.preventDefault();const subject=intents.find(item=>item.id===intent)?.title||"ATP enquiry";window.location.href=`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Name: ${form.name}\nEmail: ${form.email}\nPhone: ${form.phone}\n\n${form.message}`)}`};return <main className="contactV3">
  <PageHero eyebrow={copy("contact.hero.eyebrow","Talk to ATP")} title={copy("contact.hero.title","Let’s get you\non court.")} image={communityImage} text={<><span className="contactLine"><Icon icon="solar:map-point-wave-linear" aria-hidden="true"/>{copy("contact.hero.location","Abuja, Nigeria")}</span><a className="contactLine" href={`mailto:${email}`}><Icon icon="solar:letter-linear" aria-hidden="true"/>{email}</a></>}/>
  <section className="clubSplit contactFormWrap">
   <div className="clubSplitIntro clubSticky">
    <Label>{copy("contact.form.eyebrow","Start here")}</Label>
    <Heading>{copy("contact.form.title","What can we help with?")}</Heading>
    <div className="intentGrid" role="radiogroup" aria-label={copy("contact.form.title","What can we help with?")}>{intents.map(item=><button type="button" role="radio" aria-checked={intent===item.id} key={item.id} className={intent===item.id?"active":""} onClick={()=>setIntent(item.id)}><Icon icon={item.icon} aria-hidden="true"/><span><strong>{item.title}</strong><small>{item.text}</small></span></button>)}</div>
   </div>
   <form onSubmit={submit}>
    <label>Full name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Your name" autoComplete="name"/></label>
    <div><label>Email<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="you@example.com" autoComplete="email"/></label><label>Phone<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="Phone number" autoComplete="tel"/></label></div>
    <label>Message<textarea required value={form.message} onChange={e=>setForm({...form,message:e.target.value})} placeholder="Tell us what you need…"/></label>
    <AtpButton type="submit" variant="lime">{copy("contact.form.submit","Open email")}</AtpButton>
    <p>{copy("contact.form.note","This opens your email app with the enquiry prepared.")}</p>
   </form>
  </section>
 </main>}
