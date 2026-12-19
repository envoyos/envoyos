import widget from "@envoyos/widget"

const button = document.querySelector("button")
const sun = document.querySelector("circle")
let twentyFour = widget.settings.twentyFour
let timer

function paint() {
  const now = new Date()
  const fraction = (now.getHours() + now.getMinutes() / 60) / 24

  button.classList.toggle("night", fraction < .25 || fraction > .75)
  document.querySelector("#location").textContent = widget.settings.location
  document.querySelector("time").textContent = now.toLocaleTimeString("en-GB", {
    hourCycle: twentyFour ? "h23" : "h12",
    hour: "2-digit",
    minute: "2-digit"
  })

  sun.setAttribute("cx", 3 + 194 * fraction)
  sun.setAttribute("cy", 37 - 124 * fraction * (1 - fraction))
  clearTimeout(timer)
  timer = setTimeout(paint, 60000 - Date.now() % 60000)
}

button.addEventListener("click", () => {
  twentyFour = !twentyFour
  paint()
})

widget.onSettingsChange((settings) => {
  twentyFour = settings.twentyFour
  paint()
})

paint()
