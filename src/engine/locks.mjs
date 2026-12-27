// The UI and offline validator share this projection. No locked payload reaches the card.
export function projectStory(event, story, events, date, review=false) {
  if (!story || date<event.date) return null
  const ended=date>=(event.endDate ?? event.date)
  const visible=review || ended
  const turns=story.turns.filter(t=>review || t.date<=date)
  const links=story.relations.flatMap(link=>{
    const target=events.find(e=>e.id===link.target)
    if (!target || (!review && (date<link.unlock || date<target.date))) return []
    return [{...link,title:target.title,date:target.date}]
  })
  const result=visible ? {summary:event.summary,impact:story.impact,limit:story.limit} : null
  return {title:story.title,background:story.background,objectives:story.objectives,turns,links,result,ended}
}
