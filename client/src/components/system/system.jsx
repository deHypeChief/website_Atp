/* eslint-disable react/prop-types */
import { isValidElement, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { titleLines } from "../../libs/title-lines";
import "./system.css";

export function Reveal({children,className="",delay=0,as:Tag="div"}){
  const ref=useRef(null); const [visible,setVisible]=useState(false);
  useEffect(()=>{const node=ref.current;if(!node)return;const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setVisible(true);observer.disconnect()}},{threshold:.12});observer.observe(node);return()=>observer.disconnect()},[]);
  return <Tag ref={ref} style={{"--reveal-delay":`${delay}ms`}} className={`atpReveal ${visible?"isVisible":""} ${className}`}>{children}</Tag>
}

/**
 * A heading set the ATP ROYALE way: wide black capitals, line by line, with the last line
 * in the soft serif. Each line rises out of its own mask as it scrolls into view.
 */
export function Heading({as:Tag="h2",children,className="",soft=true}){
  if(typeof children!=="string")return <Tag className={`clubLines ${className}`}>{children}</Tag>;
  const lines=titleLines(children);
  // A long word can't wrap inside its line's mask, so long titles are set a size smaller.
  const longest=Math.max(...lines.flatMap(line=>line.split(/\s+/)).map(word=>word.length));
  return <Tag className={`clubLines ${longest>9?"isLong":""} ${className}`} data-lines="">
    {lines.map((line,index)=><span className="Ln" key={index}><span className="LnIn">{soft&&lines.length>1&&index===lines.length-1?<em>{line}</em>:line}</span></span>)}
  </Tag>;
}

/** The section label: a green plus, a short rule, then the words. */
export function Label({children,className=""}){return children?<p className={`clubLabel ${className}`}>{children}</p>:null}

export function AtpButton({to,href,download,children,variant="lime",icon="solar:arrow-right-up-linear",className="",type="button",onClick}){
  const content=<>{children}{icon&&<Icon icon={icon} aria-hidden="true"/>}</>;
  const classes=`atpButton ${variant} ${className}`;
  if(href)return <a className={classes} href={href} download={download}>{content}</a>;
  return to?<Link className={classes} to={to}>{content}</Link>:<button type={type} onClick={onClick} className={classes}>{content}</button>
}

export function SectionHeading({eyebrow,title,text,light=false,action}){
  return <div className={`atpSectionHead ${light?"light":""}`}>
    <div><Label>{eyebrow}</Label><Heading>{title}</Heading></div>
    {(text||action)&&<div className="atpSectionSide">{text&&<p>{text}</p>}{action}</div>}
  </div>
}

/** A photo card with a clipped corner; on the home page several sit together as slanted panels. */
export function SportCard({image,eyebrow,title,text,to,icon="solar:arrow-right-up-linear",className=""}){
  return <Link to={to} className={`sportCard ${className}`}>
    <span className="sportCardPic"><img src={image} alt="" loading="lazy"/></span>
    <span className="sportCardShade"/>
    <div><small>{eyebrow}</small><h3>{title}</h3>{text&&<p>{text}</p>}<em>Open<Icon icon={icon} aria-hidden="true"/></em></div>
  </Link>
}

export function ScoreTape({items}){return <div className="scoreTape">{items.map(item=><div key={item.label}><Icon icon={item.icon} aria-hidden="true"/><p><strong>{item.value}</strong><span>{item.label}</span></p></div>)}</div>}

/**
 * A stock photo from libs/stock, in black and white. ATP's own photos stay in colour, so
 * the club's people always stand out from the stand-ins.
 */
export function StockPhoto({photo,className="",sizes="100vw",eager=false}){
  if(!photo)return null;
  return <img className={`${photo.mono?"clubBW":"clubGrade"} ${className}`} src={photo.src} srcSet={photo.srcSet} sizes={sizes} alt={photo.alt||""} loading={eager?"eager":"lazy"} decoding="async" style={{objectPosition:photo.position}}/>;
}

const asText=title=>{
  if(typeof title==="string")return title;
  // Older callers pass <Lines>{text}</Lines>; the text inside is what we set.
  if(isValidElement(title)&&typeof title.props?.children==="string")return title.props.children;
  return null;
};

/**
 * The page header: the label and a big set title on the left, the page's photo on the right
 * behind a slanted cut, like the ATP ROYALE section pages.
 */
export function PageHero({eyebrow,title,text,image,actions,compact=false}){
  const words=asText(title);
  return <header className={`atpPageHero ${compact?"compact":""} ${image?"":"noPic"}`}>
    <div className="atpPageHeroIn">
      <div className="atpPageHeroCopy">
        <Label>{eyebrow}</Label>
        {words!==null?<Heading as="h1">{words}</Heading>:<h1 className="clubLines">{title}</h1>}
        {text&&<p className="atpPageHeroText">{text}</p>}
        {actions&&<div className="atpPageHeroActions">{actions}</div>}
      </div>
      {image&&<div className={`atpPageHeroPic ${typeof image==="object"?"isStock":""}`} data-parallax="">{typeof image==="object"?<StockPhoto photo={image} sizes="(max-width: 960px) 100vw, 50vw" eager/>:<img src={image} alt=""/>}</div>}
    </div>
  </header>
}
